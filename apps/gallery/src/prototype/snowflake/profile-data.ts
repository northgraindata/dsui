/*
 * A finished query's operators, invented from its text and named as
 * `GET_QUERY_OPERATOR_STATS` names them. That function gives each operator's
 * rows, its share of the query's time and where the time went; it answers only
 * for a completed query of the last 14 days. A plan before a run comes from
 * `EXPLAIN`.
 */
import { bytes, count, millis } from "../shared/format";
import type { Operator, Profile } from "../shared/profile";
import { itemByKey, items, MAIN } from "./catalog-data";
import type { Query } from "./data";

const find = (name: string) =>
  itemByKey.get(name.toUpperCase()) ??
  items.find(
    (item) => item.database === MAIN && item.name === name.toUpperCase(),
  );

export const namesIn = (sql: string) =>
  [
    ...sql.matchAll(
      /\b(?:from|join|using)\s+([a-z_][\w.]*\.[\w.]+|[a-z_]\w*)(?!\s*\()/gi,
    ),
  ]
    .map((match) => match[1] ?? "")
    .filter((name) => !name.startsWith("@"));

export const findItem = find;

type Node = Omit<Operator, "inputs" | "rows"> & {
  inputs: Node[];
  rows: number;
  weight: number;
};

const clause = (sql: string, start: string, ends: string) =>
  new RegExp(`\\b${start}\\b([\\s\\S]*?)(\\b(?:${ends})\\b|;|$)`, "i")
    .exec(sql)?.[1]
    ?.replace(/\s+/g, " ")
    .trim();

function tree(sql: string, partitions: [number, number]): Node | undefined {
  const where = clause(sql, "where", "group by|order by|limit");
  const scans = namesIn(sql).flatMap((name, at): Node[] => {
    const item = find(name);
    if (!item) return [];
    const total = item.rows ?? 100_000;
    const share = at === 0 && partitions[1] ? partitions[0] / partitions[1] : 1;
    const rows = Math.round(total * share);
    return [
      {
        id: `scan-${at}`,
        name: "TableScan",
        detail: item.key,
        inputs: [],
        rows,
        weight: rows,
        facts:
          at === 0 && partitions[1]
            ? [
                [
                  "Partitions scanned",
                  `${partitions[0].toLocaleString("en")} of ${partitions[1].toLocaleString("en")}`,
                ],
              ]
            : [],
      },
    ];
  });
  const [first, ...others] = scans;
  if (!first) return;
  let top = first;
  const add = (
    id: string,
    name: string,
    detail: string,
    rows: number,
    weight: number,
    extra: Node[] = [],
  ) => {
    top = { id, name, detail, rows, weight, inputs: [top, ...extra] };
  };
  if (where)
    add(
      "filter",
      "Filter",
      where,
      Math.max(1, Math.round(top.rows * 0.8)),
      top.rows * 0.04,
    );
  for (const [at, right] of others.entries())
    add(
      `join-${at}`,
      "Join",
      clause(sql, "on", "where|group by|order by|limit") ?? "",
      top.rows,
      top.rows * 0.6,
      [right],
    );
  const groups = clause(sql, "group by", "order by|limit");
  if (groups)
    add(
      "aggregate",
      "Aggregate",
      `by ${groups}`,
      Math.min(top.rows, 12),
      top.rows * 0.18,
    );
  else if (/\b(count|sum|avg|min|max)\s*\(/i.test(sql))
    add("aggregate", "Aggregate", "into one row", 1, top.rows * 0.05);
  const order = clause(sql, "order by", "limit");
  if (order) add("sort", "Sort", `by ${order}`, top.rows, top.rows * 0.1);
  add("result", "Result", "returns the rows", top.rows, 1);
  return top;
}

const all = (node: Node): Node[] => [node, ...node.inputs.flatMap(all)];

const planned = (node: Node): Operator => ({
  id: node.id,
  name: node.name,
  detail: node.detail,
  inputs: node.inputs.map(planned),
});

export function planOf(
  sql: string,
  partitions: [number, number],
): Profile | undefined {
  const root = tree(sql, partitions);
  return root ? { root: planned(root) } : undefined;
}

export function profileOf(query: Query): Profile | undefined {
  const root = tree(query.sql, query.partitions);
  if (!root) return;
  // What goes into the result is what the query returned.
  root.rows = query.rows;
  const [last] = root.inputs;
  if (last) last.rows = query.rows;
  const nodes = all(root);
  const total = nodes.reduce((sum, node) => sum + node.weight, 0);
  for (const node of nodes)
    node.ms = (query.ms * node.weight) / Math.max(1, total);
  const spilled = query.spilledLocal + query.spilledRemote;
  if (spilled) {
    const worst = [...nodes].sort((a, b) => b.weight - a.weight)[0];
    if (worst) worst.warning = `Spilled ${bytes(spilled)} to disk`;
  }
  const remote = (1 - query.cache) * 0.6;
  const local = query.cache * 0.1 + (query.spilledLocal ? 0.12 : 0);
  const processing = Math.max(0.1, 0.97 - remote - local);
  return {
    root: root as Operator,
    breakdown: [
      ["Processing", processing],
      ["Local disk I/O", local],
      ["Remote disk I/O", Math.max(0, 1 - processing - local - 0.03)],
      ["Network", 0.012],
      ["Synchronization", 0.011],
      ["Initialization", 0.007],
    ],
    statistics: [
      ["Total time", millis(query.ms)],
      ["Bytes scanned", bytes(query.bytes)],
      ["Scanned from cache", `${(query.cache * 100).toFixed(1)}%`],
      [
        "Partitions scanned",
        query.partitions[1]
          ? `${query.partitions[0].toLocaleString("en")} of ${query.partitions[1].toLocaleString("en")}`
          : "None",
      ],
      [
        "Spilled locally",
        query.spilledLocal ? bytes(query.spilledLocal) : "Nothing",
      ],
      [
        "Spilled remotely",
        query.spilledRemote ? bytes(query.spilledRemote) : "Nothing",
      ],
      ["Rows returned", count(query.rows)],
    ],
  };
}
