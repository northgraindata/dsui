import { defineComponent } from "@northgraindata/dsui-adapter-sdk";

/** What can be started from a page, which depends on the connection. */
export const DbtRunActions = defineComponent<{
  place: "overview" | "runs" | "jobs" | "resource" | "test";
  /** What the dialog starts with selected. */
  select?: string;
  /** On a resource's page: its id, and the selector to copy. */
  resourceKey?: string;
  copy?: string;
  /** Starts with the dialog open. */
  open?: boolean;
}>({
  id: "dbt/run-actions",
  path: "./components/run-actions.tsx",
});

/** A run's nodes on the threads dbt ran them on. */
export const DbtRunTimeline = defineComponent<{ runId: string }>({
  id: "dbt/run-timeline",
  path: "./components/run-timeline-view.tsx",
});

/** Saves one artifact. */
export const DbtDownload = defineComponent<{ name: string }>({
  id: "dbt/download",
  path: "./components/download-button.tsx",
});

/** The documentation, from its front page to one resource's. */
export const DbtDocs = defineComponent<{ id: string }>({
  id: "dbt/docs",
  path: "./components/docs-view.tsx",
});

/** Cancel, retry and run again for one run. */
export const DbtRunControls = defineComponent<{ runId: string }>({
  id: "dbt/run-controls",
  path: "./components/run-controls.tsx",
});

/** One resource: overview, columns, SQL, lineage and runs. */
export const DbtResource = defineComponent<{
  resourceKey: string;
  tab: string;
}>({
  id: "dbt/resource",
  path: "./components/resource-view.tsx",
});

/** Everything in the project, as a list or as lineage. */
export const DbtCatalog = defineComponent<{
  type: string;
  status: string;
  tag: string;
  view: string;
  select: string;
}>({
  id: "dbt/catalog",
  path: "./components/catalog-view.tsx",
});

/** What is failing, source freshness, the latest build and what is running. */
export const DbtOverview = defineComponent<Record<string, never>>({
  id: "dbt/overview",
  path: "./components/overview-view.tsx",
});
