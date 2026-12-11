/* How the API's wire values read to a person. */
import type { Row, TableField } from "./client.js";

export function bytes(value: number): string {
  const units = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${unit && size < 100 ? size.toFixed(1) : Math.round(size)} ${units[unit]}`;
}

export function count(value: number): string {
  if (value < 10_000) return value.toLocaleString("en-US");
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function millis(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
  if (ms < 3_600_000)
    return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`;
  return `${Math.floor(ms / 3_600_000)}h ${Math.floor((ms % 3_600_000) / 60_000)}m`;
}

/** Epoch milliseconds, which the API sends as a string. */
export const isoTime = (value: string | undefined) =>
  value ? new Date(Number(value)).toISOString() : null;

type Cell = { v: unknown };

/** The wire's `{f: [{v}]}` nesting, put back into records and lists. */
function value(field: TableField, raw: unknown): unknown {
  if (raw === null || raw === undefined) return null;
  if (field.mode === "REPEATED")
    return (raw as Cell[]).map((entry) =>
      value({ ...field, mode: "NULLABLE" }, entry.v),
    );
  if (field.fields)
    return Object.fromEntries(
      field.fields.map((child, at) => [
        child.name,
        value(child, (raw as Row).f[at]?.v),
      ]),
    );
  // Seconds since the epoch, as a float.
  if (field.type === "TIMESTAMP")
    return new Date(Number(raw) * 1000).toISOString();
  return raw;
}

export const records = (fields: readonly TableField[], rows: readonly Row[]) =>
  rows.map((row) =>
    Object.fromEntries(
      fields.map((field, at) => [field.name, value(field, row.f[at]?.v)]),
    ),
  );

export interface FlatColumn {
  name: string;
  type: string;
  badges: string[];
  comment?: string;
}

/** Nested fields as their own rows, named by their path. */
export const flatten = (
  fields: readonly TableField[],
  parent = "",
): FlatColumn[] =>
  fields.flatMap((field) => {
    const name = `${parent}${field.name}`;
    return [
      {
        name,
        type: field.type,
        badges: field.mode && field.mode !== "NULLABLE" ? [field.mode] : [],
        comment: field.description,
      },
      ...flatten(field.fields ?? [], `${name}.`),
    ];
  });
