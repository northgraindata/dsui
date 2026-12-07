/**
 * Reads the repository's CHANGELOG.md (Keep a Changelog format) into releases.
 * The file is generated, so the site only reads it and never writes to it.
 */
export type Change = { text: string };
export type Section = { title: string; changes: Change[] };
export type Release = {
  version: string;
  date: string | null;
  intro: string[];
  sections: Section[];
};

const RELEASE = /^## \[([^\]]+)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?\s*$/;

export function parseChangelog(source: string): Release[] {
  const releases: Release[] = [];
  let release: Release | undefined;
  let section: Section | undefined;
  let paragraph: string[] = [];

  const flush = () => {
    if (release && !section && paragraph.length > 0)
      release.intro.push(paragraph.join(" "));
    paragraph = [];
  };

  for (const raw of source.split("\n")) {
    const line = raw.trimEnd();
    const heading = RELEASE.exec(line);
    if (heading) {
      flush();
      release = {
        version: heading[1] ?? "",
        date: heading[2] ?? null,
        intro: [],
        sections: [],
      };
      section = undefined;
      releases.push(release);
      continue;
    }
    if (!release) continue;
    if (line.startsWith("### ")) {
      flush();
      section = { title: line.slice(4).trim(), changes: [] };
      release.sections.push(section);
    } else if (line.startsWith("- ") && section) {
      section.changes.push({ text: line.slice(2).trim() });
    } else if (line.trim() === "") {
      flush();
    } else if (!section) {
      paragraph.push(line.trim());
    } else if (section.changes.length > 0 && /^\s+\S/.test(raw)) {
      // A wrapped bullet continues the one before it.
      const last = section.changes[section.changes.length - 1];
      if (last) last.text += ` ${line.trim()}`;
    }
  }
  flush();
  return releases.filter(
    (item) =>
      item.intro.length > 0 || item.sections.some((s) => s.changes.length),
  );
}

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Inline code and links only; everything else is escaped text. */
export function inline(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
    );
}

const GROUPS: Record<string, string> = {
  feat: "Added",
  fix: "Fixed",
  perf: "Improved",
};

/** Turns the body of a generated GitHub release into sections of changes. */
export function parseReleaseNotes(body: string): Section[] {
  const sections = new Map<string, Section>();
  let inChanges = false;
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("## ")) {
      inChanges = line === "## Changes";
      continue;
    }
    if (!inChanges || !line.startsWith("- ")) continue;
    const text = line
      .slice(2)
      .replace(
        /\s+—\s+\[[^\]]+\]\([^)]*\)(\s+\(\[[^\]]+\]\([^)]*\)\))?\s*$/,
        "",
      )
      .replace(/\s+\(#\d+\)$/, "")
      .replace(/\s+\(DSUI-\d+\)/, "");
    const typed = /^(\w+)(?:\([^)]*\))?!?:\s*(.+)$/.exec(text);
    const title = (typed && GROUPS[typed[1] ?? ""]) || "Changed";
    const section = sections.get(title) ?? { title, changes: [] };
    const note = typed?.[2] ?? text;
    section.changes.push({
      text: note.charAt(0).toUpperCase() + note.slice(1),
    });
    sections.set(title, section);
  }
  const order = ["Added", "Improved", "Changed", "Fixed"];
  return [...sections.values()].sort(
    (a, b) => order.indexOf(a.title) - order.indexOf(b.title),
  );
}

type GithubRelease = {
  tag_name: string;
  body: string | null;
  published_at: string | null;
  draft: boolean;
};

/** Published releases of the repository, newest first. Empty when GitHub cannot be reached. */
export async function fetchReleases(): Promise<Release[]> {
  try {
    const token = process.env.GITHUB_TOKEN;
    const response = await fetch(
      "https://api.github.com/repos/northgraindata/dsui/releases?per_page=100",
      {
        headers: {
          Accept: "application/vnd.github+json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    );
    if (!response.ok) return [];
    const items = (await response.json()) as GithubRelease[];
    return items
      .filter((item) => !item.draft)
      .map((item) => ({
        version: item.tag_name.replace(/^v/, ""),
        date: item.published_at?.slice(0, 10) ?? null,
        intro: [],
        sections: parseReleaseNotes(item.body ?? ""),
      }))
      .filter((item) => item.sections.length > 0);
  } catch {
    return [];
  }
}
