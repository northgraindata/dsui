/* What the documentation's pages and its exported file both compute. */
import type { DocResource, Docs } from "./model.js";

export interface Block {
  kind: "heading" | "list" | "paragraph" | "code";
  /** A heading's depth; 0 otherwise. */
  level: number;
  lines: string[];
}

/**
 * Markdown as headings, lists, fenced code and paragraphs. As in Markdown
 * itself, a heading or a list needs no empty line around it.
 */
export function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  let open: Block | undefined;
  let fenced: string[] | undefined;
  const close = () => {
    if (open) blocks.push(open);
    open = undefined;
  };
  for (const line of text.split("\n")) {
    if (line.trimStart().startsWith("```")) {
      close();
      if (fenced) blocks.push({ kind: "code", level: 0, lines: fenced });
      fenced = fenced ? undefined : [];
      continue;
    }
    if (fenced) {
      fenced.push(line);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const item = /^\s*[-*]\s+(.*)$/.exec(line);
    if (!line.trim()) close();
    else if (heading) {
      close();
      blocks.push({
        kind: "heading",
        level: heading[1]?.length ?? 1,
        lines: [heading[2] ?? ""],
      });
    } else if (item) {
      if (open?.kind !== "list") {
        close();
        open = { kind: "list", level: 0, lines: [] };
      }
      open.lines.push(item[1] ?? "");
    } else if (open?.kind === "list" && /^\s/.test(line))
      open.lines[open.lines.length - 1] += ` ${line.trim()}`;
    else {
      if (open?.kind !== "paragraph") {
        close();
        open = { kind: "paragraph", level: 0, lines: [] };
      }
      open.lines.push(line.trim());
    }
  }
  close();
  if (fenced) blocks.push({ kind: "code", level: 0, lines: fenced });
  return blocks;
}

/** Blocks written back as Markdown. */
const written = (blocks: readonly Block[]) =>
  blocks
    .map((block) => {
      if (block.kind === "heading")
        return `${"#".repeat(block.level)} ${block.lines[0]}`;
      if (block.kind === "list")
        return block.lines.map((line) => `- ${line}`).join("\n");
      return block.kind === "code"
        ? ["```", ...block.lines, "```"].join("\n")
        : block.lines.join("\n");
    })
    .join("\n\n");

export interface Readme {
  title: string;
  lead: string;
  rest: string;
}

/**
 * A title and a lead are used only when the overview was written that way;
 * otherwise the project's name heads the page.
 */
export function readmeOf(overview: string, projectName: string): Readme {
  const blocks = blocksOf(overview);
  const heading =
    blocks[0]?.kind === "heading" && blocks[0].level === 1
      ? blocks.shift()
      : undefined;
  const lead =
    blocks[0]?.kind === "paragraph" ? blocks.shift()?.lines.join(" ") : "";
  return {
    title: heading?.lines[0] ?? projectName,
    lead: lead ?? "",
    rest: written(blocks),
  };
}

export interface Layers {
  ordered: boolean;
  /** Folders by step. Folders in one step do not depend on each other. */
  steps: string[][];
}

/**
 * The model folders arranged by how data moves between them. Nothing is
 * assumed from their names: the order comes from the models' dependencies.
 */
export function layersOf(
  models: readonly { key: string; folder: string; deps: readonly string[] }[],
): Layers {
  const folderOf = new Map(models.map((model) => [model.key, model.folder]));
  const parents = new Map<string, Set<string>>(
    models.map((model) => [model.folder, new Set()]),
  );
  for (const model of models)
    for (const dep of model.deps) {
      const from = folderOf.get(dep);
      if (from !== undefined && from !== model.folder)
        parents.get(model.folder)?.add(from);
    }
  const step = new Map<string, number>();
  const visiting = new Set<string>();
  let looped = false;
  const rank = (folder: string): number => {
    const known = step.get(folder);
    if (known !== undefined) return known;
    if (visiting.has(folder)) {
      looped = true;
      return 0;
    }
    visiting.add(folder);
    let value = 0;
    for (const parent of parents.get(folder) ?? [])
      value = Math.max(value, rank(parent) + 1);
    visiting.delete(folder);
    step.set(folder, value);
    return value;
  };
  const folders = [...parents.keys()];
  for (const folder of folders) rank(folder);
  if (looped) return { ordered: false, steps: [folders.sort()] };
  const steps: string[][] = [];
  for (const folder of folders) {
    const at = step.get(folder) ?? 0;
    steps[at] ??= [];
    steps[at].push(folder);
  }
  return { ordered: true, steps: steps.filter(Boolean) };
}

const DESCRIBED = ["model", "source", "seed", "snapshot"];

/** How much of the project is described. */
export function coverage(docs: Docs) {
  const resources = docs.resources.filter((item) =>
    DESCRIBED.includes(item.type),
  );
  const columns = resources.flatMap((item) => item.columns);
  return {
    resources: [
      resources.filter((item) => item.description).length,
      resources.length,
    ] as const,
    columns: [
      columns.filter((column) => column.description).length,
      columns.length,
    ] as const,
    undocumented: resources.filter((item) => !item.description),
  };
}

export const sizeOf = (bytes: number) =>
  bytes < 1e6
    ? `${(bytes / 1e3).toFixed(0)} KB`
    : bytes < 1e9
      ? `${(bytes / 1e6).toFixed(1)} MB`
      : `${(bytes / 1e9).toFixed(1)} GB`;

export const TYPE_LABELS: Record<
  DocResource["type"],
  [label: string, plural: string]
> = {
  source: ["Source", "Sources"],
  seed: ["Seed", "Seeds"],
  model: ["Model", "Models"],
  snapshot: ["Snapshot", "Snapshots"],
  exposure: ["Exposure", "Exposures"],
  semantic_model: ["Semantic model", "Semantic models"],
  metric: ["Metric", "Metrics"],
};
