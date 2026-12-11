/*
 * SQL with the dry run's answer beside Run: how much the statement will read,
 * known before it costs anything.
 */
import { bytes, millis, seeded } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { ProfileView } from "../shared/profile";
import { sampleRows } from "../shared/sample";
import { type Result, Workbench } from "../shared/workbench";
import { readOnly } from "./access";
import { columnar, items } from "./catalog-data";
import { type Job, ME, PROJECT } from "./data";
import { Header } from "./parts";
import { findItem, namesIn, profileOf } from "./profile-data";

const LIMIT = 1024 ** 4;

const relations = items
  .filter((item) => columnar.has(item.kind) && item.project === PROJECT)
  .map((item) => ({
    schema: item.dataset,
    name: item.name,
    kind: item.kind === "view" ? ("view" as const) : ("table" as const),
    columns: item.columns,
  }));

type Estimate = { error: string } | { bytes: number };

/** Stands in for `jobs.query` with `dryRun`. */
function dryRun(sql: string): Estimate {
  const names = namesIn(sql);
  const missing = names.find((name) => !findItem(name));
  if (missing)
    return {
      error: `Not found: Table ${missing} was not found in location US`,
    };
  let total = 0;
  for (const name of names) {
    const item = findItem(name);
    if (!item) continue;
    const filtered =
      item.partitionedBy &&
      new RegExp(`where[\\s\\S]*\\b${item.partitionedBy}\\b`, "i").test(sql);
    if (item.requireFilter && !filtered)
      return {
        error: `Cannot query over table '${item.key}' without a filter over column(s) '${item.partitionedBy}' that can be used for partition elimination`,
      };
    const columns = /select\s+\*/i.test(sql) ? 1 : 0.35;
    total += (item.bytes ?? 2e9) * columns * (filtered ? 0.04 : 1);
  }
  return { bytes: Math.round(total) };
}

const reading = (sql: string) => /^\s*(select|with)\b/i.test(sql);

/** The columns the statement names, or all of them for `*`. */
function selected(sql: string, all: readonly { name: string; type: string }[]) {
  const list = /select\s+([\s\S]*?)\s+from\b/i.exec(sql)?.[1] ?? "*";
  if (list.trim() === "*") return all.filter((c) => c.type !== "RECORD");
  return list.split(/,(?![^(]*\))/).map((part) => {
    const name = /([a-z_]\w*)\s*$/i.exec(part.trim())?.[1] ?? "f0_";
    const type = /\b(sum|avg)\s*\(/i.test(part)
      ? "NUMERIC"
      : /\bcount\s*\(/i.test(part)
        ? "INT64"
        : (all.find((c) => c.name === name)?.type ?? "STRING");
    return { name, type };
  });
}

function execute(sql: string): Result {
  if (readOnly && !reading(sql))
    return {
      error: "This connection is read-only; only SELECT statements can run.",
    };
  const estimate = dryRun(sql);
  if ("error" in estimate) return { error: estimate.error };
  if (estimate.bytes > LIMIT)
    return {
      error: `Query exceeded limit for bytes billed: ${LIMIT}. ${estimate.bytes} or higher required.`,
    };
  const item = findItem(namesIn(sql)[0] ?? "");
  if (!item)
    return { columns: ["f0_"], types: ["INT64"], rows: [["1"]], total: 1 };
  const next = seeded(sql);
  const total = /\bgroup\s+by\b/i.test(sql)
    ? 12
    : Math.min(Number(/\blimit\s+(\d+)/i.exec(sql)?.[1] ?? 1_000), 10_000);
  const ms = Math.round(600 + next() * 6_000);
  const columns = selected(sql, item.columns);
  const run: Job = {
    id: "this-run",
    sql,
    user: ME,
    source: "Console",
    status: "DONE",
    at: new Date(),
    ms,
    slotMs: ms * 40,
    processed: estimate.bytes,
    billed: estimate.bytes,
    cacheHit: false,
    rows: total,
    reservation: "adhoc",
  };
  const profile = profileOf(run);
  return {
    columns: columns.map((c) => c.name),
    types: columns.map((c) => c.type),
    rows: sampleRows(columns, total),
    total,
    stats: `${millis(ms)} · ${bytes(estimate.bytes)} billed`,
    profile: profile ? (
      <ProfileView profile={profile} timeLabel="Slot time" />
    ) : undefined,
  };
}

function Estimated({ sql }: { sql: string }) {
  if (!sql.trim()) return null;
  const estimate = dryRun(sql);
  const failed = "error" in estimate;
  const over = !failed && estimate.bytes > LIMIT;
  return (
    <span className="bq-estimate" data-bad={failed || over} role="status">
      <Glyph name={failed || over ? "alert" : "check"} size={13} />
      {failed ? (
        <span title={estimate.error}>{estimate.error}</span>
      ) : (
        <span>
          Will read {bytes(estimate.bytes)}
          {over ? ". Over this connection's 1 TiB limit" : ""}
        </span>
      )}
    </span>
  );
}

const starter =
  "SELECT c.segment, SUM(o.total_price) AS revenue\nFROM `acme-analytics.marts.fct_orders` o\nJOIN `acme-analytics.marts.dim_customers` c USING (customer_id)\nWHERE o.order_date >= '2026-01-01'\nGROUP BY c.segment\nORDER BY revenue DESC";

export function SqlPage({ query }: { query: URLSearchParams }) {
  return (
    <>
      <Header art="query" title="SQL" />
      <Workbench
        id="bq:sql"
        relations={relations}
        database={PROJECT}
        qualified={(item) => `\`${PROJECT}.${item.schema}.${item.name}\``}
        firstOpen="marts.fct_orders"
        firstSql={starter}
        sql={query.get("sql") ?? undefined}
        execute={execute}
        downloads={["CSV", "JSON"]}
        tools={(sql) => <Estimated sql={sql} />}
      />
    </>
  );
}
