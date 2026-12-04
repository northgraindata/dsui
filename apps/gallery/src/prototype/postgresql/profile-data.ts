/*
 * A statement's plan nodes, invented from its text and named as `EXPLAIN` names
 * them. The real source is `EXPLAIN (FORMAT JSON)`, with `ANALYZE, BUFFERS`
 * for what a run measured. A node's time there includes its children and is
 * per loop, so DSUI has to work out each node's own.
 */
import { bytes, count, millis } from "../shared/format";
import type { Operator, Profile } from "../shared/profile";
import { type Item, itemByKey, items } from "./catalog-data";

const clause = (sql: string, start: string, ends: string) =>
  new RegExp(`\\b${start}\\b([\\s\\S]*?)(\\b(?:${ends})\\b|;|$)`, "i")
    .exec(sql)?.[1]
    ?.replace(/\s+/g, " ")
    .trim();

export const findItem = (database: string, name: string): Item | undefined =>
  itemByKey.get(`${database}.${name}`) ??
  itemByKey.get(`${database}.public.${name}`) ??
  items.find((item) => item.database === database && item.name === name);

export const namesIn = (sql: string) =>
  [...sql.matchAll(/\b(?:from|join)\s+([a-z_][\w.]*)(?!\s*\()/gi)].map(
    (match) => match[1] ?? "",
  );

type Node = Omit<Operator, "inputs" | "rows"> & {
  inputs: Node[];
  rows: number;
  estimate: number;
  weight: number;
};

function scan(item: Item, at: number, where: string): Node {
  const total = item.rows ?? 40_000;
  const column = /\b([a-z_]+)\s*(=|>|<|>=|like|->>)/i.exec(where)?.[1];
  const filtered = Boolean(where) && at === 0;
  const index =
    filtered && column
      ? item.indexes.find(
          (entry) => entry.valid && entry.definition.includes(`(${column})`),
        )
      : undefined;
  const rows = Math.max(
    1,
    Math.round(total * (filtered ? (index ? 0.00001 : 0.04) : 1)),
  );
  // Estimates for an expression over JSON are far off without statistics for it.
  const guess = /->>/.test(where) && at === 0 ? 0.02 : 0.9;
  return {
    id: `scan-${at}`,
    name: index ? "Index Scan" : "Seq Scan",
    detail: `${item.schema}.${item.name}${index ? ` using ${index.name}` : ""}`,
    inputs: [],
    rows,
    estimate: Math.max(1, Math.round(rows * (filtered ? guess : 1))),
    weight: index ? rows * 4 : total,
    facts: [
      ...(filtered
        ? [[index ? "Index condition" : "Filter", where] as [string, string]]
        : []),
      ...(filtered && !index
        ? [
            ["Rows removed by filter", (total - rows).toLocaleString("en")] as [
              string,
              string,
            ],
          ]
        : []),
    ],
  };
}

function tree(database: string, sql: string): Node | undefined {
  const where = clause(sql, "where", "group by|order by|limit") ?? "";
  const [first, ...others] = namesIn(sql).flatMap((name, at) => {
    const item = findItem(database, name);
    return item ? [scan(item, at, where)] : [];
  });
  if (!first) return;
  let top = others.reduce<Node>((left, right, at) => {
    const hash: Node = {
      id: `hash-${at}`,
      name: "Hash",
      detail: "builds the hash table",
      inputs: [right],
      rows: right.rows,
      estimate: right.estimate,
      weight: right.rows * 0.4,
    };
    return {
      id: `join-${at}`,
      name: "Hash Join",
      detail: clause(sql, "on|using", "where|group by|order by|limit") ?? "",
      inputs: [left, hash],
      rows: left.rows,
      estimate: left.estimate,
      weight: left.rows * 0.7,
    };
  }, first);
  const add = (
    id: string,
    name: string,
    detail: string,
    rows: number,
    weight: number,
  ) => {
    top = { id, name, detail, rows, estimate: rows, weight, inputs: [top] };
  };
  const groups = clause(sql, "group by", "order by|limit");
  if (groups)
    add(
      "group",
      "HashAggregate",
      `by ${groups}`,
      Math.min(top.rows, 624),
      top.rows * 0.5,
    );
  else if (/\b(count|sum|avg|min|max)\s*\(/i.test(sql))
    add("aggregate", "Aggregate", "into one row", 1, top.rows * 0.15);
  const order = clause(sql, "order by", "limit");
  if (order) add("sort", "Sort", `by ${order}`, top.rows, top.rows * 0.9);
  const limit = Number(/\blimit\s+(\d+)/i.exec(sql)?.[1] ?? 0);
  if (limit) add("limit", "Limit", String(limit), Math.min(top.rows, limit), 1);
  return top;
}

export const resultSize = (database: string, sql: string) =>
  tree(database, sql)?.rows;

const all = (node: Node): Node[] => [node, ...node.inputs.flatMap(all)];

/** A plan has only what the planner expects. */
const expected = (node: Node): Operator => ({
  id: node.id,
  name: node.name,
  detail: node.detail,
  hint: `about ${count(node.estimate)} rows expected`,
  inputs: node.inputs.map(expected),
});

export function planOf(database: string, sql: string): Profile | undefined {
  const root = tree(database, sql);
  return root ? { root: expected(root) } : undefined;
}

export function profileOf(
  database: string,
  sql: string,
  ms: number,
): Profile | undefined {
  const root = tree(database, sql);
  if (!root) return;
  const nodes = all(root);
  const total = nodes.reduce((sum, node) => sum + node.weight, 0);
  let spilled = 0;
  for (const node of nodes) {
    node.ms = (ms * node.weight) / Math.max(1, total);
    const off = node.rows / Math.max(1, node.estimate);
    if (off >= 10 || off <= 0.1)
      node.warning = `Expected ${count(node.estimate)} rows, got ${count(node.rows)}`;
    const facts: [string, string][] = [
      ["Estimated rows", node.estimate.toLocaleString("en")],
      ...(node.facts ?? []),
    ];
    const input = node.inputs[0]?.rows ?? 0;
    if (node.name === "Sort" && input > 100_000) {
      spilled = input * 64;
      node.warning = `Sort spilled ${bytes(spilled)} to disk`;
      facts.push(["Sort method", "external merge"]);
    }
    node.facts = facts;
  }
  const read = nodes
    .filter((node) => !node.inputs.length)
    .reduce((sum, node) => sum + node.weight, 0);
  return {
    root: root as Operator,
    statistics: [
      ["Planning time", "0.41 ms"],
      ["Execution time", millis(ms)],
      ["Buffers in cache", count(Math.round(read / 40))],
      ["Buffers read", count(Math.round(read / 900))],
      ["Temp written", spilled ? bytes(spilled) : "Nothing"],
    ],
  };
}
