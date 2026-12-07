/*
 * How a SELECT is carried out, as a tree of operators. Invented from the
 * statement's text. The real sources are `EXPLAIN json = 1, indexes = 1` for
 * the plan and `system.processors_profile_log` for what a run measured.
 */

import { bytes, count, millis, seeded } from "../shared/format";
import {
  flatten,
  type Operator,
  type Profile as Shared,
} from "../shared/profile";
import { isMergeTree, type Table, tableByKey } from "./catalog";

export interface Pruning {
  index: string;
  condition: string;
  /** Granules left after this index. */
  left: number;
}

/** A shared operator; a read also knows what its indexes skipped. */
export interface Read extends Operator {
  inputs: Read[];
  index?: { granules: number; steps: Pruning[] };
}

export interface Profile extends Shared {
  root: Read;
}

export interface Run {
  ms: number;
  readRows: number;
  readBytes: number;
  resultRows: number;
  memory: number;
  marks: [number, number];
}

const clause = (sql: string, start: string, ends: string) =>
  new RegExp(`\\b${start}\\b([\\s\\S]*?)(\\b(?:${ends})\\b|;|$)`, "i")
    .exec(sql)?.[1]
    ?.replace(/\s+/g, " ")
    .trim();

const found = (name: string) =>
  tableByKey.get(name) ?? tableByKey.get(`default.${name}`);

/** The tables a statement reads, in the order it names them. */
export const readsOf = (sql: string) =>
  [...sql.matchAll(/\b(?:from|join)\s+([a-z_][\w.]*)/gi)].flatMap(
    (match) => found(match[1] ?? "") ?? [],
  );

/** How far each index narrows the read, as `EXPLAIN indexes = 1` reports. */
function pruned(table: Table, where: string) {
  const granules = Math.max(1, Math.round(table.rows / 8_192));
  const dated =
    Boolean(table.partitionBy) && /\b(ts|day|timestamp)\b\s*[<>=]/i.test(where);
  const first = /[a-z_]+/i.exec(table.orderBy?.replace("(", "") ?? "")?.[0];
  const keyed = Boolean(first && new RegExp(`\\b${first}\\b`).test(where));
  const kept = Math.max(1, Math.ceil(granules * (dated ? 0.17 : 1)));
  const steps: Pruning[] = [
    {
      index: "MinMax",
      condition: dated ? "Date range in WHERE" : "true",
      left: kept,
    },
    {
      index: "Partition",
      condition: table.partitionBy ?? "true",
      left: kept,
    },
    {
      index: "PrimaryKey",
      condition: table.orderBy ?? "",
      left: Math.max(1, Math.ceil(kept * (keyed ? 0.004 : 1))),
    },
  ];
  return { granules, steps };
}

function indexed(index: Read["index"]) {
  const left = index?.steps.at(-1)?.left;
  return index && left !== undefined
    ? {
        index,
        hint: `${left.toLocaleString("en")} of ${index.granules.toLocaleString("en")} granules`,
      }
    : {};
}

function reading(sql: string): Read[] {
  const where = clause(sql, "where", "group by|order by|limit") ?? "";
  return readsOf(sql).map((table, at) => ({
    id: `read-${at}`,
    name: isMergeTree(table) ? "Read" : "Read from shards",
    detail: table.key,
    inputs: [],
    ...indexed(isMergeTree(table) ? pruned(table, where) : undefined),
  }));
}

function planOf(sql: string): Read | undefined {
  const [first, ...others] = reading(sql);
  if (!first) return;
  let top = others.reduce<Read>(
    (left, right, at) => ({
      id: `join-${at}`,
      name: "Join",
      detail: clause(sql, "using|on", "where|group by|order by|limit") ?? "",
      inputs: [left, right],
    }),
    first,
  );
  const add = (id: string, name: string, detail: string) => {
    top = { id, name, detail, inputs: [top] };
  };
  const groups = clause(sql, "group by", "order by|limit");
  if (groups) add("aggregate", "Aggregate", `by ${groups}`);
  else if (/\b(count|sum|uniq\w*|avg|min|max|quantile\w*)\s*\(/i.test(sql))
    add("aggregate", "Aggregate", "into one row");
  const order = clause(sql, "order by", "limit");
  if (order) add("sort", "Sort", `by ${order}`);
  const limit = clause(sql, "limit", "settings|format");
  if (limit) add("limit", "Limit", limit);
  return top;
}

/** Read time grows with what goes in; some kinds cost more per row. */
const cost: Record<string, number> = {
  Join: 0.55,
  Aggregate: 0.35,
  Sort: 0.9,
  Limit: 0.02,
};

function measure(root: Read, run: Run) {
  const all: Read[] = [];
  const weights = new Map<Read, number>();
  const walk = (node: Read): number => {
    const received = node.inputs.map(walk);
    const input = received.reduce((sum, rows) => sum + rows, 0);
    if (!node.inputs.length) {
      const reads = Number(node.id.split("-")[1]);
      // The first table is the large side; the rest share what is left.
      node.rows = Math.round(run.readRows * (reads ? 0.08 : 0.92));
      weights.set(node, node.rows);
    } else {
      const groups = Math.max(run.resultRows, 1);
      node.rows =
        node.name === "Join"
          ? (received[0] ?? 0)
          : node.name === "Limit"
            ? run.resultRows
            : node.name === "Aggregate"
              ? Math.min(input, groups)
              : input;
      weights.set(node, input * (cost[node.name] ?? 0.1));
    }
    all.push(node);
    return node.rows;
  };
  walk(root);
  if (all.length === 1) root.rows = run.resultRows;
  const total = [...weights.values()].reduce((sum, value) => sum + value, 0);
  const threads = run.ms * 3.1;
  for (const node of all) {
    node.ms = (threads * (weights.get(node) ?? 0)) / Math.max(1, total);
    const waited = run.ms * (0.2 + seeded(`${node.id}:${run.ms}`)() * 0.5);
    node.facts = [["Waiting for input", millis(waited)]];
  }
}

export function profileOf(sql: string, run?: Run): Profile | undefined {
  const root = planOf(sql);
  if (!root) return;
  if (!run) return { root };
  measure(root, run);
  const [selected, total] = run.marks;
  const granules: [string, string][] = total
    ? [
        [
          "Granules read",
          `${selected.toLocaleString("en")} of ${total.toLocaleString("en")}`,
        ],
      ]
    : [];
  return {
    root,
    statistics: [
      ...granules,
      ["Rows read", count(run.readRows)],
      ["Data read", bytes(run.readBytes)],
      ["Peak memory", bytes(run.memory)],
      ["CPU time", millis(run.ms * 2.3)],
      ["Reading disk", millis(run.ms * 0.14)],
    ],
  };
}
