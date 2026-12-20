/** Characters that start something italics would break: code, lists, headings, quotes, tables. */
const STRUCTURED = /^\s*(```|[-*+] |\d+[.)] |#{1,6} |> |\|)/;

/**
 * What the model says before it goes to use a tool is narration, not the
 * answer. It is set in italics so it reads as thinking out loud and the answer
 * after it stands apart.
 */
export function italicNarration(text: string): string {
  let fenced = false;
  return text
    .split("\n")
    .map((line) => {
      if (line.trimStart().startsWith("```")) fenced = !fenced;
      const bare = line.trim();
      if (fenced || !bare || STRUCTURED.test(line)) return line;
      // Already emphasised as a whole, or holding a marker that would end it early.
      if (/^(\*[^*].*\*|_[^_].*_)$/.test(bare) || bare.includes("*"))
        return line;
      return `*${bare}*`;
    })
    .join("\n");
}

/**
 * The reply as it is shown while it is written: the text of every earlier step
 * as narration, then the current step's text as the answer.
 */
export function withNarration(
  blocks: ReadonlyMap<string, string>,
  currentStep: number,
): string {
  const parts: string[] = [];
  for (const [key, text] of blocks) {
    const step = Number(key.slice(0, key.indexOf(":")));
    if (text.trim())
      parts.push(step < currentStep ? italicNarration(text) : text);
  }
  return parts.join("\n\n");
}
