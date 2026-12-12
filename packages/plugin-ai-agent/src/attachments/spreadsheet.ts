import { Buffer } from "node:buffer";
import { unzipSync } from "fflate";
import readXlsxFile from "read-excel-file/node";
import { MAX_TEXT_BYTES } from "./attachments";

/** A workbook is a zip: a small file can unpack to far more than it looks. */
const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;

export const isSpreadsheet = (name: string) =>
  name.toLowerCase().endsWith(".xlsx");

function refuseOversized(data: Buffer) {
  let unpacked = 0;
  // Only reads the sizes: nothing is unpacked.
  unzipSync(data, {
    filter: ({ originalSize }) => {
      unpacked += originalSize;
      return false;
    },
  });
  if (unpacked > MAX_UNPACKED_BYTES) throw new Error("Workbook is too large");
}

function cell(value: unknown) {
  if (value === null || value === undefined) return "";
  const text =
    value instanceof Date
      ? value.toISOString().replace("T00:00:00.000Z", "")
      : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Every sheet as CSV under its name, so a model can read it. What does not fit
 * is left out and said to be, never silently.
 */
export async function spreadsheetText(data: Buffer) {
  refuseOversized(data);
  const sheets = await readXlsxFile(data);
  const lines = sheets.flatMap(({ sheet, data: rows }) => [
    `# Sheet: ${sheet} (${rows.length} rows)`,
    ...rows.map((row) => row.map(cell).join(",")),
  ]);
  // All the sheets first, so whoever reads only the start knows what is there.
  if (sheets.length > 1)
    lines.unshift(
      `# Sheets: ${sheets.map(({ sheet, data }) => `${sheet} (${data.length} rows)`).join(", ")}`,
    );
  const kept: string[] = [];
  // Room for the note below.
  let room = MAX_TEXT_BYTES - 200;
  for (const line of lines) {
    room -= Buffer.byteLength(line) + 1;
    if (room < 0) break;
    kept.push(line);
  }
  if (kept.length < lines.length)
    kept.push(
      `# Cut here: ${lines.length - kept.length} more lines did not fit and were not read.`,
    );
  return kept.join("\n");
}
