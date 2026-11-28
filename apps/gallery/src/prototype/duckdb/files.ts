/*
 * Invented files. DuckDB's `glob()` lists files only, so folders come from
 * their paths, and `read_blob` gives a file's size and time of change.
 */

import type { FileEntry } from "../shared/file-picker";
import { seeded } from "../shared/format";
import type { LoadSource } from "../shared/load-data";
import { ago } from "../shared/time";

export const ROOT = "/data";

const months = ["2026-11", "2026-10", "2026-09", "2026-08"];

const paths = [
  ...months.flatMap((month) => [
    `exports/orders-${month}.parquet`,
    `exports/refunds-${month}.csv`,
  ]),
  "exports/README.md",
  "exports/revenue.parquet",
  ...["shopify", "stripe", "hubspot"].flatMap((source) =>
    ["customers", "orders", "events"].map(
      (feed) => `landing/${source}/${feed}.ndjson.gz`,
    ),
  ),
  "landing/stripe/backfill/charges-2025.csv.gz",
  "reference/countries.csv",
  "reference/fx_rates.parquet",
  "reference/plan_prices.xlsx",
  "warehouse.duckdb",
  "reference.duckdb",
];

export const files: FileEntry[] = paths.map((path, at) => {
  const next = seeded(path);
  return {
    path: `${ROOT}/${path}`,
    size: Math.round(2_000 + next() ** 3 * 900_000_000),
    modified: ago(at * 190 + next() * 600),
  };
});

export const readable = (path: string) =>
  /\.(csv|tsv|parquet|json|ndjson)(\.gz)?$/i.test(path);

const columnsFor: [RegExp, [string, string][]][] = [
  [
    /customers|countries/,
    [
      ["customer_id", "BIGINT"],
      ["email", "VARCHAR"],
      ["plan", "VARCHAR"],
      ["country", "VARCHAR"],
      ["created_on", "DATE"],
    ],
  ],
  [
    /events/,
    [
      ["event_id", "UUID"],
      ["happened_at", "TIMESTAMP"],
      ["event", "VARCHAR"],
      ["device", "VARCHAR"],
    ],
  ],
];

/** What `DESCRIBE` says about a file. */
export const describe = (path: string) =>
  (
    columnsFor.find(([pattern]) => pattern.test(path))?.[1] ?? [
      ["order_id", "BIGINT"],
      ["ordered_at", "TIMESTAMP"],
      ["status", "VARCHAR"],
      ["country", "VARCHAR"],
      ["amount", "DOUBLE"],
    ]
  ).map(([name = "", type = ""]) => ({ name, type }));

export const source: LoadSource = {
  files,
  root: ROOT,
  accepts: readable,
  describe,
  exists: (path) =>
    /^[a-z][a-z\d+.-]*:\/\//i.test(path) ||
    files.some((file) => file.path === path),
  missing: (path) =>
    `IO Error: No files found that match the pattern "${path}"`,
};
