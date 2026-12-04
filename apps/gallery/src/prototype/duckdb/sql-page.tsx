/* SQL against the instance, with how DuckDB carried each statement out. */
import { Button } from "@northgraindata/dsui-ui";
import { millis, seeded } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { ProfileView } from "../shared/profile";
import { sampleRows } from "../shared/sample";
import { type Result, Workbench } from "../shared/workbench";
import { connection } from "./access";
import { items, MAIN, qualified } from "./catalog-data";
import { Header } from "./parts";
import {
  findItem,
  namesIn,
  planOf,
  profileOf,
  resultSize,
} from "./profile-data";

/** The most rows the page asks for. */
const SHOWN = 10_000;

const relations = items
  .filter((item) => item.kind === "table" || item.kind === "view")
  .map((item) => ({
    schema:
      item.database === MAIN ? item.schema : `${item.database}.${item.schema}`,
    name: item.name,
    kind: item.kind === "table" ? ("table" as const) : ("view" as const),
    columns: item.columns,
    definition: item.kind === "view" ? item.definition : undefined,
    key: item.key,
  }));

function unknown(sql: string) {
  const name = namesIn(sql).find((entry) => !findItem(entry));
  return name
    ? {
        error: `Catalog Error: Table with name ${name.split(".").pop()} does not exist!`,
      }
    : undefined;
}

/** A statement that only reads can be run again to be measured. */
const reads = (sql: string) =>
  /^\s*(select|with|from)\b/i.test(sql) &&
  !/\b(insert|update|delete|create|drop|alter)\b/i.test(sql);

const duration = (sql: string) =>
  Math.round(
    /\blike\b/i.test(sql)
      ? 12_000 + seeded(sql)() * 8_000
      : 8 + seeded(sql)() * 400,
  );

/** The columns a grouped statement returns, named as DuckDB names them. */
function selected(sql: string) {
  const list = /\bselect\b([\s\S]*?)\bfrom\b/i.exec(sql)?.[1] ?? "";
  return list.split(/,(?![^(]*\))/).map((entry) => {
    const alias = /\bas\s+(\w+)\s*$/i.exec(entry)?.[1];
    const name =
      alias ?? entry.trim().replace(/^\w+\.(?=\w+$)/, "") ?? "column";
    const type = /\bcount\s*\(/i.test(entry)
      ? "BIGINT"
      : /\b(sum|avg|min|max)\s*\(/i.test(entry)
        ? "DOUBLE"
        : "VARCHAR";
    return { name, type };
  });
}

const groupValues: Record<string, string[]> = {
  plan: ["free", "team", "business", "enterprise"],
  status: ["shipped", "paid", "pending", "refunded", "cancelled"],
  event: ["page_view", "search", "add_to_cart", "checkout", "signup"],
  device: ["desktop", "mobile", "tablet"],
};

/** One row for each group, in the order the statement asks for. */
function groupedRows(
  sql: string,
  columns: { name: string; type: string }[],
  count: number,
) {
  const rows = sampleRows(columns, count).map((row, at) =>
    row.map((value, column) => {
      const name = columns[column]?.name ?? "";
      return groupValues[name]?.[at] ?? value;
    }),
  );
  const order = /\border\s+by\s+(\w+)(\s+desc)?/i.exec(sql);
  const by = columns.findIndex(
    (column, at) => column.name === order?.[1] || String(at + 1) === order?.[1],
  );
  if (by < 0) return rows;
  const way = order?.[2] ? -1 : 1;
  return rows.sort(
    (a, b) =>
      way * String(a[by]).localeCompare(String(b[by]), "en", { numeric: true }),
  );
}

function execute(sql: string): Result {
  const missing = unknown(sql);
  if (missing) return missing;
  const item = findItem(namesIn(sql)[0] ?? "");
  if (!item)
    return { columns: ["1"], types: ["INTEGER"], rows: [["1"]], total: 1 };
  const limit = Number(/\blimit\s+(\d+)/i.exec(sql)?.[1] ?? SHOWN + 1);
  const grouped = /\bgroup\s+by\b/i.test(sql);
  const total = grouped
    ? (resultSize(sql) ?? 1)
    : Math.min(limit, item.rows ?? 5_000);
  const columns = grouped ? selected(sql) : item.columns;
  const ms = duration(sql);
  // A server writes its profile on its own machine, out of DSUI's reach.
  const profile = connection === "quack" ? undefined : profileOf(sql, ms);
  return {
    columns: columns.map((column) => column.name),
    types: columns.map((column) => column.type),
    rows: grouped
      ? groupedRows(sql, columns, Math.min(total, SHOWN))
      : sampleRows(columns, total > SHOWN ? SHOWN : total),
    total,
    stats: millis(ms),
    profile: profile ? <ProfileView profile={profile} /> : undefined,
  };
}

function explain(sql: string, analyze: boolean): Result {
  const missing = unknown(sql);
  if (missing) return missing;
  const profile = analyze ? profileOf(sql, duration(sql)) : planOf(sql);
  return profile
    ? {
        plan: <ProfileView profile={profile} />,
        title: analyze ? "Profile" : "Plan",
      }
    : { error: "Nothing in this statement reads a table." };
}

const starter =
  connection === "memory"
    ? "SELECT status, count(*), sum(amount)\nFROM orders_import\nGROUP BY status\nORDER BY 2 DESC;"
    : "SELECT c.plan, count(*) AS orders, avg(o.amount) AS average\nFROM marts.fct_orders AS o\nJOIN marts.dim_customers AS c USING (customer_id)\nWHERE o.ordered_at >= current_date - INTERVAL 30 DAY\nGROUP BY c.plan\nORDER BY orders DESC;";

export function SqlPage({ query }: { query: URLSearchParams }) {
  return (
    <>
      <Header art="query" title="SQL" />
      <Workbench
        id={`dk:sql:${connection}`}
        relations={relations}
        qualified={(relation) => {
          const item = items.find(
            (entry) =>
              entry.name === relation.name &&
              relation.schema.endsWith(entry.schema),
          );
          return item ? qualified(item) : relation.name;
        }}
        firstOpen={
          connection === "memory" ? "main.orders_import" : "marts.fct_orders"
        }
        firstSql={starter}
        sql={query.get("sql") ?? undefined}
        execute={execute}
        downloads={["CSV", "JSON"]}
        tools={(sql, show) => (
          <>
            <Button
              variant="ghost"
              size="small"
              disabled={!sql.trim()}
              onClick={() => show(explain(sql, false))}
            >
              <Glyph name="bolt" size={13} />
              Explain
            </Button>
            {connection === "quack" ? (
              <Button
                variant="ghost"
                size="small"
                disabled={!reads(sql)}
                title="Runs the statement on the server and measures it"
                onClick={() => show(explain(sql, true))}
              >
                <Glyph name="clock" size={13} />
                Explain analyze
              </Button>
            ) : null}
          </>
        )}
      />
    </>
  );
}
