/*
 * A query's operators, invented from its text and named as DuckDB names them.
 * The real sources are `EXPLAIN (FORMAT json)` for a plan and the profiling
 * output (or `EXPLAIN ANALYZE`) for a run.
 */
import { bytes, count, millis, seeded } from "../shared/format";
import type { Operator, Profile } from "../shared/profile";
import { type Item, itemByKey, items, MAIN } from "./catalog-data";

const clause = (sql: string, start: string, ends: string) =>
  new RegExp(`\\b${start}\\b([\\s\\S]*?)(\\b(?:${ends})\\b|;|$)`, "i")
    .exec(sql)?.[1]
    ?.replace(/\s+/g, " ")
    .trim();

export const findItem = (name: string) =>
  itemByKey.get(name) ??
  itemByKey.get(`${MAIN}.${name}`) ??
  items.find((item) => item.database === MAIN && item.name === name);

/** The names a statement reads from, as it wrote them. */
export const namesIn = (sql: string) =>
  [...sql.matchAll(/\b(?:from|join)\s+([a-z_][\w.]*)(?!\s*\()/gi)].map(
    (match) => match[1] ?? "",
  );

/** `rows` and `estimate` of each operator, before any time is measured. */
type Node = Omit<Operator, "inputs" | "rows"> & {
  inputs: Node[];
  rows: number;
  estimate: number;
};

function scan(item: Item, at: number, where: string): Node {
  const total = item.rows ?? 40_000;
  const filtered = Boolean(where) && at === 0;
  const rows = Math.max(1, Math.round(total * (filtered ? 0.18 : 1)));
  // DuckDB estimates a text match far worse than a comparison.
  const guess = /\blike\b/i.test(where) && at === 0 ? 0.04 : 0.7;
  return {
    id: `scan-${at}`,
    name: "Table scan",
    detail: item.key,
    inputs: [],
    rows,
    estimate: Math.max(1, Math.round(rows * (filtered ? guess : 1))),
    facts: [
      ["Rows scanned", total.toLocaleString("en")],
      ...(filtered ? [["Filters", where] as [string, string]] : []),
    ],
  };
}

/** How many groups a column makes, for the columns with few values. */
const few: Record<string, number> = {
  plan: 4,
  country: 38,
  status: 5,
  event: 5,
  device: 3,
  currency: 4,
};

const groupsIn = (by: string, rows: number) =>
  Math.min(rows, few[by.split(".").pop()?.trim() ?? ""] ?? 640);

function tree(sql: string): Node | undefined {
  const where = clause(sql, "where", "group by|order by|limit") ?? "";
  const [first, ...others] = namesIn(sql).flatMap((name, at) => {
    const item = findItem(name);
    return item ? [scan(item, at, where)] : [];
  });
  if (!first) return;
  let top = others.reduce<Node>(
    (left, right, at) => ({
      id: `join-${at}`,
      name: "Hash join",
      detail: clause(sql, "using|on", "where|group by|order by|limit") ?? "",
      inputs: [left, right],
      rows: left.rows,
      estimate: left.estimate,
    }),
    first,
  );
  const add = (id: string, name: string, detail: string, rows: number) => {
    top = { id, name, detail, rows, estimate: rows, inputs: [top] };
  };
  const groups = clause(sql, "group by", "order by|limit");
  const limit = Number(/\blimit\s+(\d+)/i.exec(sql)?.[1] ?? 0);
  if (groups)
    add("group", "Hash group by", `by ${groups}`, groupsIn(groups, top.rows));
  else if (/\b(count|sum|avg|min|max)\s*\(/i.test(sql))
    add("aggregate", "Ungrouped aggregate", "into one row", 1);
  const order = clause(sql, "order by", "limit");
  if (order && limit)
    add("top", "Top N", `${limit} by ${order}`, Math.min(top.rows, limit));
  else if (order) add("order", "Order by", `by ${order}`, top.rows);
  else if (limit)
    add("limit", "Streaming limit", String(limit), Math.min(top.rows, limit));
  return top;
}

const weights: Record<string, number> = {
  "Table scan": 1,
  "Hash join": 0.8,
  "Hash group by": 0.55,
  "Ungrouped aggregate": 0.1,
  "Top N": 0.2,
  "Order by": 1.1,
  "Streaming limit": 0.01,
};

/** A plan knows only what DuckDB expects, not what will come out. */
const expected = (node: Node): Operator => ({
  id: node.id,
  name: node.name,
  detail: node.detail,
  hint: `about ${count(node.estimate)} rows expected`,
  inputs: node.inputs.map(expected),
});

export function planOf(sql: string): Profile | undefined {
  const root = tree(sql);
  return root ? { root: expected(root) } : undefined;
}

const all = (node: Node): Node[] => [node, ...node.inputs.flatMap(all)];

/** The rows the statement hands back. */
export const resultSize = (sql: string) => tree(sql)?.rows;

export function profileOf(sql: string, ms: number): Profile | undefined {
  const root = tree(sql);
  if (!root) return;
  const nodes = all(root);
  const work = (node: Node) =>
    (node.inputs.reduce((sum, input) => sum + input.rows, 0) || node.rows) *
    (weights[node.name] ?? 0.2);
  const total = nodes.reduce((sum, node) => sum + work(node), 0);
  for (const node of nodes) {
    node.ms = (ms * 5.4 * work(node)) / Math.max(1, total);
    const off = node.rows / Math.max(1, node.estimate);
    if (off >= 10 || off <= 0.1)
      node.warning = `Expected ${count(node.estimate)} rows, got ${count(node.rows)}`;
    node.facts = [
      ["Estimated rows", node.estimate.toLocaleString("en")],
      ...(node.facts ?? []),
    ];
  }
  const scanned = nodes
    .filter((node) => !node.inputs.length)
    .reduce((sum, node) => sum + (findItem(node.detail)?.rows ?? 40_000), 0);
  const peak = Math.min(11.8, 0.02 + scanned / 40_000_000) * 1024 ** 3;
  const spill = ms > 10_000 ? (1 + seeded(sql)()) * 1024 ** 3 : 0;
  return {
    root: root as Operator,
    statistics: [
      ["Duration", millis(ms)],
      ["CPU time", millis(ms * 5.4)],
      ["Rows scanned", count(scanned)],
      ["Peak memory", bytes(peak)],
      ["Spilled to disk", spill ? bytes(spill) : "Nothing"],
    ],
  };
}
