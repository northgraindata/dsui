/* SQL on a chosen warehouse, with the plan before and the profile after. */
import { Button, Select } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { millis, seeded } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { ProfileView } from "../shared/profile";
import { sampleRows } from "../shared/sample";
import { type Result, Workbench } from "../shared/workbench";
import { readOnly } from "./access";
import { columnar, items } from "./catalog-data";
import { type Query, warehouses } from "./data";
import { Header } from "./parts";
import { findItem, namesIn, planOf, profileOf } from "./profile-data";

const relations = items
  .filter((item) => columnar.has(item.kind))
  .map((item) => ({
    schema: `${item.database}.${item.schema}`,
    name: item.name,
    kind: item.kind === "view" ? ("view" as const) : ("table" as const),
    columns: item.columns,
  }));

function unknown(sql: string) {
  const name = namesIn(sql).find((entry) => !findItem(entry));
  return name
    ? {
        error: `002003: SQL compilation error:\nObject '${name.toUpperCase()}' does not exist or not authorized.`,
      }
    : undefined;
}

/** What a read-only connection lets through, as the adapter checks it. */
const reading = (sql: string) =>
  /^\s*(select|with|show|describe|desc|explain|list|use)\b/i.test(sql);

const partitionsFor = (sql: string): [number, number] =>
  /\bwhere\b/i.test(sql) ? [491, 3_242] : [3_242, 3_242];

function execute(warehouse: string, sql: string): Result {
  if (readOnly && !reading(sql))
    return {
      error:
        "This connection is read-only; only SELECT, SHOW, DESCRIBE and EXPLAIN statements can run.",
    };
  const missing = unknown(sql);
  if (missing) return missing;
  const item = findItem(namesIn(sql)[0] ?? "");
  if (!item)
    return { columns: ["1"], types: ["NUMBER"], rows: [["1"]], total: 1 };
  const next = seeded(sql);
  const grouped = /\bgroup\s+by\b/i.test(sql);
  const total = grouped
    ? 12
    : Math.min(Number(/\blimit\s+(\d+)/i.exec(sql)?.[1] ?? 1_000), 10_000);
  const run: Query = {
    id: "this-run",
    sql,
    user: "YOU",
    warehouse,
    status: "SUCCESS",
    at: new Date(),
    ms: Math.round(600 + next() * 6_000),
    queuedMs: 0,
    bytes: Math.round(next() * 2e9),
    rows: total,
    partitions: partitionsFor(sql),
    cache: next() * 0.5,
    spilledLocal: 0,
    spilledRemote: 0,
  };
  const profile = profileOf(run);
  return {
    columns: item.columns.map((c) => c.name),
    types: item.columns.map((c) => c.type),
    rows: sampleRows(item.columns, total),
    total,
    stats: millis(run.ms),
    profile: profile ? (
      <ProfileView profile={profile} timeLabel="Time, from its share" />
    ) : undefined,
  };
}

function explain(sql: string): Result {
  const missing = unknown(sql);
  if (missing) return missing;
  const profile = planOf(sql, partitionsFor(sql));
  return profile
    ? { plan: <ProfileView profile={profile} />, title: "Plan" }
    : { error: "Nothing in this statement reads a table." };
}

const starter =
  "SELECT c.SEGMENT, SUM(o.TOTAL_PRICE) AS REVENUE\nFROM ANALYTICS.MARTS.FCT_ORDERS o\nJOIN ANALYTICS.MARTS.DIM_CUSTOMERS c ON c.CUSTOMER_ID = o.CUSTOMER_ID\nWHERE o.ORDER_DATE >= '2026-01-01'\nGROUP BY c.SEGMENT\nORDER BY REVENUE DESC;";

export function SqlPage({ query }: { query: URLSearchParams }) {
  const [warehouse, setWarehouse] = useState("BI_WH");
  const chosen = warehouses.find((item) => item.name === warehouse);
  return (
    <>
      <Header
        art="query"
        title="SQL"
        actions={
          <Select
            ariaLabel="Warehouse"
            value={warehouse}
            onValueChange={setWarehouse}
            options={warehouses.map((item) => ({
              value: item.name,
              label: item.name,
              description: `${item.size} · ${item.state === "SUSPENDED" ? "suspended, resumes when used" : "running"}`,
              icon: <Glyph name="bolt" size={14} />,
            }))}
          />
        }
      />
      {chosen?.queued ? (
        <p className="sf-note">
          <Glyph name="alert" size={14} />
          {chosen.queued} queries are queued on {chosen.name}, so yours would
          wait.
        </p>
      ) : null}
      <Workbench
        id="sf:sql"
        relations={relations}
        qualified={(item) => `${item.schema}.${item.name}`}
        firstOpen="ANALYTICS.MARTS.FCT_ORDERS"
        firstSql={starter}
        sql={query.get("sql") ?? undefined}
        execute={(sql) => execute(warehouse, sql)}
        downloads={["CSV", "JSON"]}
        tools={(sql, show) => (
          <Button
            type="button"
            variant="ghost"
            size="small"
            disabled={!sql.trim()}
            onClick={() => show(explain(sql))}
          >
            <Glyph name="bolt" size={13} />
            Explain
          </Button>
        )}
      />
    </>
  );
}
