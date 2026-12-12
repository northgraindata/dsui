import { type DocPage, docsIndex } from "./docs-index.generated";

export type DocMatch = {
  path: string;
  title: string;
  description: string;
  snippet: string;
};

/**
 * Ranks the docs for a query: a title hit counts most, then the description,
 * then the body. Every word must appear somewhere in a page, so a query of
 * several words finds the page that covers all of them.
 */
export function searchDocs(query: string, limit: number): DocMatch[] {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (!words.length) return [];
  const scored: { page: DocPage; score: number }[] = [];
  for (const page of docsIndex) {
    const score = scorePage(page, words);
    if (score !== null) scored.push({ page, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.page.path.localeCompare(b.page.path))
    .slice(0, limit)
    .map(({ page }) => ({
      path: page.path,
      title: page.title,
      description: page.description,
      snippet: snippetFor(page.body, words[0] ?? ""),
    }));
}

/** The score of a page for these words, or null when one word is missing from it. */
function scorePage(page: DocPage, words: readonly string[]): number | null {
  const title = page.title.toLowerCase();
  const description = page.description.toLowerCase();
  const body = page.body.toLowerCase();
  let score = 0;
  for (const word of words) {
    const inTitle = title.includes(word);
    const inDescription = description.includes(word);
    const inBody = body.includes(word);
    if (!inTitle && !inDescription && !inBody) return null;
    score += (inTitle ? 5 : 0) + (inDescription ? 3 : 0) + (inBody ? 1 : 0);
  }
  return score;
}

/** The full text of one page, by the path search returned. */
export function readDoc(path: string): DocPage | undefined {
  return docsIndex.find((page) => page.path === path);
}

function snippetFor(body: string, word: string, radius = 120): string {
  const at = word ? body.toLowerCase().indexOf(word) : -1;
  if (at < 0) return body.slice(0, radius * 2).trim();
  const start = Math.max(0, at - radius);
  const end = Math.min(body.length, at + word.length + radius);
  return `${start > 0 ? "…" : ""}${body.slice(start, end).trim()}${end < body.length ? "…" : ""}`;
}
