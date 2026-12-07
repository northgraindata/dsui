/* SQL against one database, with the planner's plan and what a run measured. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { millis, seeded } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { ProfileView } from "../shared/profile";
import { DatabaseSelect } from "../shared/record-parts";
import { sampleRows } from "../shared/sample";
import { type Result, Workbench } from "../shared/workbench";
import { databases, items, MAIN } from "./catalog-data";
import { Header } from "./parts";
import {
  findItem,
  namesIn,
  planOf,
  profileOf,
  resultSize,
} from "./profile-data";

/** The most rows the adapter asks for. */
const SHOWN = 10_000;

const relationsOf = (database: string) =>
  items
    .filter(
      (item) =>
        item.database === database &&
        item.kind !== "sequence" &&
        item.kind !== "function",
    )
    .map((item) => ({
      schema: item.schema,
      name: item.name,
      kind: item.kind === "view" ? ("view" as const) : ("table" as const),
      columns: item.columns,
      definition: item.kind === "view" ? item.definition : undefined,
    }));

function unknown(database: string, sql: string) {
  const name = namesIn(sql).find((entry) => !findItem(database, entry));
  return name
    ? { error: `ERROR:  relation "${name}" does not exist` }
    : undefined;
}

/** A statement that can be run to be measured without changing anything. */
export const readsOnly = (sql: string) =>
  /^\s*(select|with|table|values)\b/i.test(sql) &&
  !/\b(insert|update|delete|merge|create|drop|alter|truncate|for\s+update)\b/i.test(
    sql,
  );

const duration = (sql: string) =>
  Math.round(
    /->>|order by[\s\S]*limit\s+\d{5}/i.test(sql)
      ? 2_400 + seeded(sql)() * 3_000
      : 6 + seeded(sql)() * 320,
  );

function selected(sql: string) {
  const list = /\bselect\b([\s\S]*?)\bfrom\b/i.exec(sql)?.[1] ?? "";
  return list.split(/,(?![^(]*\))/).map((entry) => {
    const alias = /\bas\s+(\w+)\s*$/i.exec(entry)?.[1];
    const name = alias ?? entry.trim().replace(/^\w+\./, "");
    const type = /\bcount\s*\(/i.test(entry)
      ? "int8"
      : /\b(sum|avg|min|max)\s*\(/i.test(entry)
        ? "numeric"
        : "text";
    return { name, type };
  });
}

function execute(database: string, sql: string): Result {
  const missing = unknown(database, sql);
  if (missing) return missing;
  const item = findItem(database, namesIn(sql)[0] ?? "");
  if (!item)
    return { columns: ["?column?"], types: ["int4"], rows: [["1"]], total: 1 };
  const grouped = /\bgroup\s+by\b/i.test(sql);
  const limit = Number(/\blimit\s+(\d+)/i.exec(sql)?.[1] ?? 1_000);
  const total = grouped
    ? Math.min(12, resultSize(database, sql) ?? 1)
    : Math.min(limit, item.rows ?? 1_000, SHOWN);
  const columns = grouped ? selected(sql) : item.columns;
  return {
    columns: columns.map((column) => column.name),
    types: columns.map((column) => column.type),
    rows: sampleRows(columns, total),
    total,
    stats: millis(duration(sql)),
  };
}

function explain(database: string, sql: string, analyze: boolean): Result {
  const missing = unknown(database, sql);
  if (missing) return missing;
  const profile = analyze
    ? profileOf(database, sql, duration(sql))
    : planOf(database, sql);
  return profile
    ? {
        plan: <ProfileView profile={profile} timeLabel="Own time" />,
        title: analyze ? "Profile" : "Plan",
      }
    : { error: "Nothing in this statement reads a table." };
}

const starters: Record<string, string> = {
  app: "SELECT a.plan, count(*) AS orders, sum(o.amount) AS revenue\nFROM sales.orders AS o\nJOIN auth.accounts AS a ON a.id = o.account_id\nWHERE o.created_at > now() - interval '30 days'\nGROUP BY a.plan\nORDER BY revenue DESC;",
};

export function SqlPage({ query }: { query: URLSearchParams }) {
  const [database, setDatabase] = useState(MAIN);
  return (
    <>
      <Header
        art="query"
        title="SQL"
        actions={
          <DatabaseSelect
            databases={databases}
            value={database}
            onChange={setDatabase}
          />
        }
      />
      <Workbench
        key={database}
        id={`pg:sql:${database}`}
        relations={relationsOf(database)}
        qualified={(item) => `${item.schema}.${item.name}`}
        firstOpen={database === MAIN ? "sales.orders" : ""}
        firstSql={starters[database] ?? "SELECT 1;"}
        sql={query.get("sql") ?? undefined}
        execute={(sql) => execute(database, sql)}
        downloads={["CSV", "JSON"]}
        tools={(sql, show) => (
          <>
            <Button
              variant="ghost"
              size="small"
              disabled={!sql.trim()}
              onClick={() => show(explain(database, sql, false))}
            >
              <Glyph name="bolt" size={13} />
              Explain
            </Button>
            <Button
              variant="ghost"
              size="small"
              disabled={!readsOnly(sql)}
              title="Runs the statement in a read-only transaction and measures it"
              onClick={() => show(explain(database, sql, true))}
            >
              <Glyph name="clock" size={13} />
              Explain analyze
            </Button>
          </>
        )}
      />
    </>
  );
}
