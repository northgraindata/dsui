import { expect, test } from "bun:test";
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { zipSync } from "fflate";
import { chatUploads } from "../chat/files";
import { spreadsheetText } from "./spreadsheet";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

const file = (name: string) => ({
  name,
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  size: fixture(name).length,
  load: async () => fixture(name),
});

test("reads every sheet as CSV, with dates as dates", async () => {
  expect(await spreadsheetText(fixture("book.xlsx"))).toBe(
    [
      "# Sheets: Countries (2 rows), Notes (1 rows)",
      "# Sheet: Countries (2 rows)",
      "code,name,since",
      'XK,"Kosovo, Republic",2008-02-17',
      "# Sheet: Notes (1 rows)",
      "42",
    ].join("\n"),
  );
});

test("takes a spreadsheet from a chat as text", async () => {
  const { uploads, skipped } = await chatUploads(
    [file("book.xlsx")],
    1_000_000,
  );
  expect(skipped).toEqual([]);
  expect(uploads[0]).toMatchObject({
    name: "book.xlsx",
    mediaType: "text/csv",
  });
});

test("does not unpack a workbook that is far larger than it looks", async () => {
  const bomb = Buffer.from(
    zipSync({ "xl/workbook.xml": new Uint8Array(60 * 1024 * 1024) }),
  );
  await expect(spreadsheetText(bomb)).rejects.toThrow("too large");
});
