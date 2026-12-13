import { Buffer } from "node:buffer";
import { INLINE_TEXT_BYTES } from "./attachments";

/** Keeps a page inside what a tool may hand back. */
const PAGE_CHARACTERS = 18_000;
export const PAGE_LINES = 500;

const count = (value: number) => value.toLocaleString("en-US");

/**
 * What goes into the prompt: a whole small file, or the start of a large one
 * with how to read the rest.
 */
export function inlineText(text: string) {
  if (Buffer.byteLength(text) <= INLINE_TEXT_BYTES) return text;
  const lines = text.split("\n");
  let room = INLINE_TEXT_BYTES;
  let shown = 0;
  for (const line of lines) {
    room -= Buffer.byteLength(line) + 1;
    if (room < 0) break;
    shown += 1;
  }
  // A single line longer than the limit still shows its start.
  const head = shown
    ? lines.slice(0, shown).join("\n")
    : (lines[0]?.slice(0, PAGE_CHARACTERS) ?? "");
  return `${head}
[Only lines 1 to ${count(Math.max(shown, 1))} of ${count(lines.length)} are shown. Read the rest with read_attachment, by line range or by searching. Do not draw conclusions about the whole file from this part.]`;
}

/**
 * Some lines of a file: a range, or those that contain a text. `next` is where
 * to go on from, when there is more.
 */
export function textPage(
  text: string,
  { from, lines, search }: { from: number; lines: number; search?: string },
) {
  const all = text.split("\n");
  const wanted = search?.toLowerCase();
  const page: string[] = [];
  let room = PAGE_CHARACTERS;
  let next: number | undefined;
  for (let index = from - 1; index < all.length; index++) {
    const line = all[index] ?? "";
    if (wanted && !line.toLowerCase().includes(wanted)) continue;
    const numbered = `${index + 1}: ${line}`.slice(0, PAGE_CHARACTERS);
    room -= numbered.length + 1;
    if (page.length >= lines || room < 0) {
      next = index + 1;
      break;
    }
    page.push(numbered);
  }
  return {
    totalLines: all.length,
    text: page.join("\n"),
    ...(next ? { next } : {}),
  };
}
