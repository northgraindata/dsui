/*
 * What is wrong now, decided once. Each issue comes from one system table, and
 * the overview, the lists and a table's own page all read this.
 */

import { errors, errorTotals } from "./activity";
import { CROWDED, fullestOf, tableByKey } from "./catalog";
import {
  crowded,
  dictionaries,
  mutations,
  replicaTrouble,
  server,
  viewFailures,
} from "./ops";

export interface Issue {
  id: string;
  kind: "parts" | "mutation" | "replica" | "view" | "dictionary";
  table: string;
  /** In a few words, such as "Inserts rejected". */
  label: string;
  /** What the server says. */
  cause: string;
  path: string;
}

export const tablePath = (key: string, tab?: string) =>
  `/catalog/${key}${tab ? `?tab=${encodeURIComponent(tab)}` : ""}`;

export const mutationPath = (id: string) => `/operations/mutations/${id}`;
export const replicaPath = (table: string) => `/cluster/replicas/${table}`;

const rejected = errorTotals.find((item) => item.code === errors.parts.code);

export const issues: Issue[] = [
  ...(crowded && rejected
    ? [
        {
          id: "parts",
          kind: "parts" as const,
          table: CROWDED,
          label: "Inserts rejected",
          cause: rejected.message,
          path: tablePath(CROWDED, "Partitions"),
        },
      ]
    : []),
  ...mutations
    .filter((item) => item.failed)
    .map((item) => ({
      id: item.id,
      kind: "mutation" as const,
      table: item.table,
      label: "Mutation failing",
      cause: item.failed?.reason ?? "",
      path: mutationPath(item.id),
    })),
  ...replicaTrouble.map((item) => ({
    id: `replica:${item.table}`,
    kind: "replica" as const,
    table: item.table,
    label: item.readonly ? "Replica read-only" : "Replica behind",
    cause:
      item.error ??
      item.queue.find((entry) => entry.error)?.error ??
      `${item.delay} s behind`,
    path: replicaPath(item.table),
  })),
  ...viewFailures.map((item) => ({
    id: `view:${item.view}`,
    kind: "view" as const,
    table: item.view,
    label: "View failing",
    cause: item.reason,
    path: tablePath(item.view),
  })),
  ...dictionaries
    .filter((item) => item.status === "FAILED")
    .map((item) => ({
      id: `dictionary:${item.key}`,
      kind: "dictionary" as const,
      table: item.key,
      label: "Dictionary failed",
      cause: item.error ?? "",
      path: tablePath(item.key),
    })),
];

export const issuesOf = (key: string) =>
  issues.filter((item) => item.table === key);

/** The share of the limit at which ClickHouse rejects inserts. */
export const partsShare = (key: string) => {
  const table = tableByKey.get(key);
  return table ? fullestOf(table) / server.throwAt : 0;
};
