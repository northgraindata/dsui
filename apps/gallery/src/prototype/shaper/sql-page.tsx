/* Single statements against Shaper's DuckDB. */
import { Button } from "@northgraindata/dsui-ui";
import { Glyph } from "../shared/glyphs";
import { go } from "../shared/ui";
import { type Result, Workbench } from "../shared/workbench";
import { access, hasKey } from "./access";
import { orders } from "./orders";
import { Header } from "./parts";
import { database, relations } from "./schema";

const SHOWN = 10_000;

function execute(sql: string): Result {
  const limit = Number(/\blimit\s+(\d+)/i.exec(sql)?.[1] ?? Infinity);
  const name = /\bfrom\s+([\w.]+)/i.exec(sql)?.[1]?.replace(/^main\./, "");
  const found = relations.find(
    (item) => item.name === name || `${item.schema}.${item.name}` === name,
  );
  if (name && !found)
    return {
      error: `error executing query: Catalog Error: Table with name ${name} does not exist!`,
    };
  if (!found) return { columns: ["result"], rows: [["1"]], total: 1 };
  if (found.name === "orders") {
    const rows = orders
      .slice(0, limit)
      .map((row) => [row.day, row.channel, row.country, String(row.amount)]);
    return {
      columns: ["day", "channel", "country", "amount"],
      types: ["DATE", "VARCHAR", "VARCHAR", "DOUBLE"],
      rows: rows.slice(0, SHOWN),
      total: rows.length,
    };
  }
  const count = Math.min(12, limit);
  return {
    columns: found.columns.map((column) => column.name),
    types: found.columns.map((column) => column.type),
    rows: Array.from({ length: count }, (_, row) =>
      found.columns.map((column, at) =>
        /DOUBLE|DECIMAL/.test(column.type)
          ? String(((row + 2) * (at + 3) * 137) % 9000)
          : column.type === "DATE"
            ? `2026-11-${String(27 - row).padStart(2, "0")}`
            : `${column.name}_${row + 1}`,
      ),
    ),
    total: count,
  };
}

export function SqlPage() {
  if (!hasKey)
    return (
      <>
        <Header art="query" title="SQL" />
        <section className="sx-locked">
          <Glyph name="plug" size={22} />
          <h2>SQL needs an API key</h2>
          <p>
            Shaper runs single statements only for an API key, not for a
            signed-in user. Add a key with the <code>data:query</code>{" "}
            permission to this service's connection.
          </p>
          {access === "user" ? (
            <Button onClick={() => go("/keys")}>Create an API key</Button>
          ) : null}
        </section>
      </>
    );
  return (
    <>
      <Header art="query" title="SQL" />
      <Workbench
        id="sx:sql"
        database={database}
        relations={relations}
        qualified={(item) =>
          item.schema === "main" ? item.name : `${item.schema}.${item.name}`
        }
        firstOpen="main.orders"
        firstSql={"SELECT *\nFROM orders\nLIMIT 100;"}
        execute={execute}
        downloads={["CSV", "XLSX", "JSON"]}
        actions={(sql, worked) => (
          <Button
            variant="ghost"
            size="small"
            disabled={!worked}
            onClick={() => go(`/dashboards/new?sql=${encodeURIComponent(sql)}`)}
          >
            <Glyph name="plus" size={13} />
            Save as dashboard
          </Button>
        )}
      />
    </>
  );
}
