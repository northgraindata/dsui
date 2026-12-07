/*
 * What is wrong now, decided once. The overview, the sidebar's counts and each
 * object's own page read this.
 */
import { bytes } from "../shared/format";
import { stamp } from "../shared/time";
import { blockers, sessionByPid, waitingOn } from "./activity";
import { items, problemsOf } from "./catalog-data";
import { archiver, replicas, server, slots } from "./server";

export interface Issue {
  id: string;
  /** Which page counts it. */
  page: "queries" | "catalog" | "replication";
  title: string;
  cause: string;
  detail: string;
  path: string;
  pid?: number;
}

export const sessionPath = (pid: number) => `/queries/sessions/${pid}`;
export const objectPath = (key: string, tab?: string) =>
  `/catalog/${key}${tab ? `?tab=${tab}` : ""}`;

const minutes = (from?: Date, to = new Date("2026-11-27T14:00:00")) =>
  from ? Math.max(0, Math.round((Number(to) - Number(from)) / 60_000)) : 0;

export const issues: Issue[] = [
  ...blockers.map((item) => {
    const waiting = waitingOn(item.pid).length;
    return {
      id: `lock-${item.pid}`,
      page: "queries" as const,
      title: `${waiting} sessions blocked by ${item.application}`,
      cause: `PID ${item.pid} is ${item.state} and holds locks the others wait for.`,
      detail: `In its transaction for ${minutes(item.transactionStart)} min`,
      path: sessionPath(item.pid),
      pid: item.pid,
    };
  }),
  ...slots
    .filter((slot) => !slot.active)
    .map((slot) => ({
      id: `slot-${slot.name}`,
      page: "replication" as const,
      title: `Inactive replication slot: ${slot.name}`,
      cause: `No consumer is reading it, and it keeps ${bytes(slot.retained)} of WAL on disk.`,
      detail: `${slot.type} slot · WAL status ${slot.status}`,
      path: "/replication",
    })),
  ...(archiver.failed && archiver.lastFailed
    ? [
        {
          id: "archiver",
          page: "replication" as const,
          title: "WAL archiving is failing",
          cause: `archive_command failed for ${archiver.lastFailedWal}`,
          detail: `${archiver.failed.toLocaleString("en")} failures · last ${stamp(archiver.lastFailed)}`,
          path: "/replication",
        },
      ]
    : []),
  ...replicas
    .filter((replica) => replica.replayMs > 60_000)
    .map((replica) => ({
      id: `replica-${replica.name}`,
      page: "replication" as const,
      title: `Replica behind: ${replica.name}`,
      cause: `${Math.round(replica.replayMs / 60_000)} min behind the primary, ${bytes(replica.behind)} still to replay`,
      detail: `${replica.state} · ${replica.sync}`,
      path: "/replication",
    })),
  ...items.flatMap((item) =>
    problemsOf(item).map((problem) => ({
      id: `${item.key}-${problem.label}`,
      page: "catalog" as const,
      title: `${problem.label}: ${item.schema}.${item.name}`,
      cause: problem.cause,
      detail: `Database ${item.database}`,
      path: objectPath(item.key, problem.tab),
    })),
  ),
];

export const nearLimit = server.connections / server.maxConnections > 0.8;
export const blockerOf = (pid: number) => sessionByPid.get(pid);
