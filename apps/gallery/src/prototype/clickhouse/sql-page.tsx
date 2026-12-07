/* SQL against the server, with what each statement cost and why. */
import { Button } from "@northgraindata/dsui-ui";
import { bytes, count, seeded } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { flatten } from "../shared/profile";
import { sampleRows } from "../shared/sample";
import { type Result, Workbench } from "../shared/workbench";
import { tableByKey, tables } from "./catalog";
import { Header } from "./parts";
import { ProfileView } from "./profile";
import { profileOf, type Read } from "./profile-data";

const relations = tables.map((item) => ({
  schema: item.database,
  name: item.name,
  kind: item.kind === "table" ? ("table" as const) : ("view" as const),
  comment: item.comment,
  columns: item.columns,
}));

const named = (sql: string) => {
  const name = /\bfrom\s+([\w.]+)/i.exec(sql)?.[1];
  return {
    name,
    table: name
      ? (tableByKey.get(name) ?? tableByKey.get(`default.${name}`))
      : undefined,
  };
};

const missing = (name: string) => ({
  error: `Code: 60. DB::Exception: Unknown table expression identifier '${name}' in scope. (UNKNOWN_TABLE)`,
});

/** The most rows the page asks the server for. */
const SHOWN = 10_000;
const emptyPlan = { id: "none", name: "", detail: "", inputs: [] };
const reads = (root: Read) => flatten(root) as Read[];

function execute(sql: string): Result {
  const { name, table } = named(sql);
  if (name && !table) return missing(name);
  if (!table)
    return {
      columns: ["1"],
      rows: [["1"]],
      total: 1,
      stats: "Read 1 row, 1 B in 0.001 s",
    };
  const limit = Number(/\blimit\s+(\d+)/i.exec(sql)?.[1] ?? SHOWN + 1);
  const total = Math.min(limit, 100_000);
  const shown = Math.min(total, SHOWN);
  const columns = table.columns;
  const indexes = reads(profileOf(sql)?.root ?? emptyPlan).flatMap(
    (node) => node.index ?? [],
  );
  // A bare LIMIT stops early. Grouping or sorting reads all the indexes leave.
  const everything =
    /\b(group by|order by)\b|\b(count|sum|uniq\w*|avg)\s*\(/i.test(sql);
  const left = indexes.reduce(
    (sum, index) => sum + (index.steps.at(-1)?.left ?? 0),
    0,
  );
  const read = everything
    ? Math.max(8_192, left * 8_192)
    : Math.min(table.rows || 8_192, Math.max(8_192, total));
  const readBytes =
    read * Math.max(24, table.uncompressed / Math.max(1, table.rows) / 3);
  const seconds = 0.004 + seeded(sql)() * 0.2 + read / 900_000_000;
  const profile = profileOf(sql, {
    ms: seconds * 1000,
    readRows: read,
    readBytes,
    resultRows: shown,
    memory: Math.min(readBytes * 1.4, 12 * 1024 ** 3),
    marks: [left, indexes.reduce((sum, index) => sum + index.granules, 0)],
  });
  return {
    columns: columns.map((column) => column.name),
    types: columns.map((column) => column.type),
    rows: sampleRows(columns, shown),
    total,
    stats: `Read ${count(read)} rows, ${bytes(readBytes)} in ${seconds.toFixed(3)} s`,
    profile: profile ? <ProfileView profile={profile} /> : undefined,
  };
}

/** The plan before a run: which operators there will be, and what is skipped. */
function explain(sql: string): Result {
  const { name, table } = named(sql);
  const profile = profileOf(sql);
  if (!table || !profile)
    return name ? missing(name) : missing("nothing to read");
  return { plan: <ProfileView profile={profile} /> };
}

const starter = `SELECT *
FROM events.events
WHERE tenant_id = 4182 AND ts > now() - INTERVAL 1 DAY
LIMIT 100;`;

export function SqlPage({ query }: { query: URLSearchParams }) {
  return (
    <>
      <Header art="query" title="SQL" />
      <Workbench
        id="ck:sql"
        relations={relations}
        qualified={(item) => `${item.schema}.${item.name}`}
        firstOpen="events.events"
        firstSql={starter}
        sql={query.get("sql") ?? undefined}
        execute={execute}
        downloads={["CSV", "JSON"]}
        tools={(sql, show) => (
          <Button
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
