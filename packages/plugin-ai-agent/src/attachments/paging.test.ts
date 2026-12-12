import { expect, test } from "bun:test";
import { INLINE_TEXT_BYTES } from "./attachments";
import { inlineText, textPage } from "./paging";

const big = Array.from(
  { length: 20_000 },
  (_, at) => `${at},country_${at}`,
).join("\n");

test("sends a small file whole, and only the start of a large one", () => {
  expect(inlineText("a,b\n1,2")).toBe("a,b\n1,2");
  const sent = inlineText(big);
  expect(sent.length).toBeLessThan(INLINE_TEXT_BYTES + 300);
  expect(sent).toStartWith("0,country_0\n");
  expect(sent).toContain("of 20,000 are shown");
});

test("reads any range, and says where to go on", () => {
  const page = textPage(big, { from: 15_000, lines: 2 });
  expect(page).toEqual({
    totalLines: 20_000,
    text: "15000: 14999,country_14999\n15001: 15000,country_15000",
    next: 15_002,
  });
  expect(textPage(big, { from: 20_000, lines: 5 }).next).toBeUndefined();
});

test("finds lines anywhere in the file", () => {
  expect(
    textPage(big, { from: 1, lines: 10, search: "COUNTRY_19999" }).text,
  ).toBe("20000: 19999,country_19999");
});

test("every page fits what a tool may return, and none skips a line", () => {
  let from: number | undefined = 1;
  let read = 0;
  while (from) {
    const page = textPage(big, { from, lines: 500 });
    expect(JSON.stringify(page).length).toBeLessThan(24_000);
    read += page.text.split("\n").length;
    from = page.next;
  }
  expect(read).toBe(20_000);
});
