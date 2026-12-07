/* What is wrong now, decided once for the overview and the sidebar's counts. */
import { stamp } from "../shared/time";
import { closeToSuspending } from "./account-data";
import { items } from "./catalog-data";
import { warehouses } from "./data";
import { objectPath, taskPath, warehousePath } from "./parts";
import { dynamicTables, failedLoads, pipes, tasks } from "./pipeline-data";
import { rootOf } from "./task-actions";

export interface Issue {
  id: string;
  page: "ingestion" | "transformation" | "catalog" | "compute" | "cost";
  title: string;
  cause: string;
  detail: string;
  path: string;
  history?: boolean[];
}

const nameOf = (key: string) => key.split(".").pop();

/** A failed task and the root it suspended are one problem. */
const failedTasks: Issue[] = tasks
  .filter((task) => task.result === "FAILED")
  .map((task) => ({
    id: task.key,
    page: "transformation",
    title: `${rootOf(task.graph).suspendedByFailures ? "Task graph suspended" : "Task failing"}: ${task.name}`,
    cause: task.error ?? "",
    detail: `${task.key} · ${stamp(task.last)}`,
    path: taskPath(task.key),
    history: task.history.map((run) => run !== "FAILED"),
  }));

/** Only the table that failed itself; those after it failed because of it. */
const failedRefreshes: Issue[] = dynamicTables
  .filter((table) => table.state === "FAILED")
  .map((table) => ({
    id: table.key,
    page: "transformation",
    title: `Dynamic table failing: ${nameOf(table.key)}`,
    cause: table.error ?? "",
    detail: `${table.key} · ${stamp(table.last)}`,
    path: objectPath(table.key, "Refreshes"),
    history: table.history,
  }));

const stalled: Issue[] = pipes
  .filter((pipe) => !["RUNNING", "PAUSED"].includes(pipe.state))
  .map((pipe) => {
    const failed = failedLoads.filter((load) => load.pipe === pipe.key);
    return {
      id: pipe.key,
      page: "ingestion",
      title: `Pipe stalled: ${nameOf(pipe.key)}`,
      cause: failed[0]?.error ?? pipe.state,
      detail: `${pipe.pending.toLocaleString("en")} files waiting · ${failed.length} failed loads`,
      path: "/ingestion?tab=Pipes",
    };
  });

const stale: Issue[] = items
  .filter((item) => item.stale)
  .map((item) => ({
    id: item.key,
    page: "catalog",
    title: `Stream is stale: ${item.name}`,
    cause: "Its changes can no longer be read.",
    detail: item.key,
    path: objectPath(item.key),
  }));

const queued: Issue[] = warehouses
  .filter((item) => item.queued)
  .map((item) => ({
    id: item.name,
    page: "compute",
    title: `${item.queued} queries queued on ${item.name}`,
    cause: `Queries wait for a free slot on this ${item.size} warehouse, which may use up to ${item.clusters[1]} clusters.`,
    detail: `${item.running} running`,
    path: warehousePath(item.name),
  }));

const spent: Issue[] = closeToSuspending.map((item) => ({
  id: item.name,
  page: "cost",
  title: `${item.name} is close to suspending warehouses`,
  cause: `${Math.round((item.used / item.quota) * 100)}% of its ${item.frequency.toLowerCase()} quota is used. It suspends ${item.warehouses.join(", ")}.`,
  detail: `${item.used.toLocaleString("en")} of ${item.quota.toLocaleString("en")} credits`,
  path: "/cost",
}));

export const issues: Issue[] = [
  ...failedTasks,
  ...failedRefreshes,
  ...stalled,
  ...queued,
  ...spent,
  ...stale,
];
