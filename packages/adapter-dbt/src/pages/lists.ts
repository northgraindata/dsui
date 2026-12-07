import {
  definePage,
  PageHeader,
  Table,
  type TableColumn,
} from "@northgraindata/dsui-adapter-sdk";
import { triggerJob } from "../actions/jobs.js";
import { art } from "../art.js";
import { DbtCatalog, DbtRunActions } from "../components.js";
import { jobList, runList, testList } from "../resources/lists.js";
import { initialFilters } from "./initial-filters.js";

const history: TableColumn = {
  id: "history",
  label: "Recent results",
  format: "history",
  width: "151px",
};

export const catalogPage = definePage({
  path: "/catalog",
  // Links such as `?type=source&status=stale` open the catalog as asked.
  render: ({ query }) => [
    DbtCatalog({
      type: query.get("type") ?? "",
      status: query.get("status") ?? "",
      tag: query.get("tag") ?? "",
      view: query.get("view") ?? "",
      select: query.get("select") ?? "",
    }),
  ],
});

export const testsPage = definePage({
  path: "/tests",
  render: ({ query }) => [
    PageHeader({ title: "Tests", art: art.tests }),
    Table({
      source: testList({}),
      variant: "records",
      noun: "test",
      paged: {
        search: "Search test or model",
        stacked: true,
        initial: initialFilters(query, {
          state: ["fail", "warn", "skipped", "pass", "none"],
        }),
        filters: [
          {
            param: "state",
            label: "All",
            style: "segments",
            options: [
              { label: "Failed", value: "fail", tone: "unavailable" },
              { label: "Warned", value: "warn", tone: "warning" },
              { label: "Skipped", value: "skipped", tone: "skipped" },
              { label: "Passed", value: "pass", tone: "healthy" },
              { label: "Not run", value: "none", tone: "muted" },
            ],
          },
          { param: "kind", label: "All test types", options: [] },
          {
            param: "severity",
            label: "Any severity",
            options: [
              { label: "Error", value: "error" },
              { label: "Warning", value: "warn" },
            ],
          },
          { param: "group", label: "All folders", options: [] },
        ],
      },
      rowActions: [
        {
          label: "Run test",
          icon: "play",
          link: { path: "/tests/:key?run=dialog", params: { key: "key" } },
          when: { field: "runnable", equals: true },
        },
      ],
      rowStatus: { label: "statusLabel", tone: "statusTone" },
      columns: [
        {
          id: "name",
          label: "Test",
          detail: { field: "note" },
          width: "minmax(220px, 2fr)",
        },
        { id: "on", label: "On", width: "minmax(140px, 1fr)" },
        { id: "severity", label: "Severity", width: "90px" },
        history,
        {
          id: "lastRunAt",
          label: "Last run",
          format: "datetime",
          width: "minmax(108px, 120px)",
        },
      ],
      rowLink: { path: "/tests/:key", params: { key: "key" } },
    }),
  ],
});

export const runsPage = definePage({
  path: "/runs",
  render: ({ query }) => [
    PageHeader({
      title: "Runs",
      art: art.runs,
      actions: DbtRunActions({ place: "runs" }),
    }),
    Table({
      source: runList({}),
      variant: "records",
      noun: "run",
      paged: {
        search: "Full run ID",
        stacked: true,
        initial: {
          ...initialFilters(query, {
            state: ["error", "active", "success", "cancelled"],
          }),
          ...(query.get("job") ? { job: query.get("job") as string } : {}),
        },
        filters: [
          // The source names the states this kind of connection can have.
          { param: "state", label: "All", style: "segments", options: [] },
          { param: "job", label: "All jobs", options: [] },
          { param: "command", label: "All commands", options: [] },
          { param: "target", label: "All targets", options: [] },
        ],
      },
      rowStatus: { label: "statusLabel", tone: "statusTone" },
      columns: [
        {
          id: "name",
          label: "Run",
          detail: { field: "detail" },
          width: "minmax(180px, 1.3fr)",
        },
        {
          id: "command",
          label: "Command",
          mono: true,
          width: "minmax(180px, 1.5fr)",
        },
        {
          id: "outcome",
          label: "Results",
          format: "split",
          width: "minmax(170px, 1fr)",
        },
        {
          id: "startedAt",
          label: "Started",
          format: "datetime",
          seconds: true,
          width: "minmax(130px, 140px)",
        },
        {
          id: "took",
          label: "Duration",
          format: "bar",
          tone: "statusTone",
          width: "minmax(120px, 150px)",
        },
      ],
      rowLink: { path: "/runs/:id", params: { id: "id" } },
    }),
  ],
});

export const jobsPage = definePage({
  path: "/jobs",
  render: () => [
    PageHeader({
      title: "Jobs",
      art: art.jobs,
      actions: DbtRunActions({ place: "jobs" }),
    }),
    Table({
      source: jobList({}),
      variant: "records",
      noun: "job",
      paged: { search: "Search jobs", filters: [] },
      rowActions: [
        {
          label: "Run job",
          icon: "play",
          action: triggerJob,
          input: { jobId: "id" },
          confirmation: {
            title: "Run this job?",
            description: "dbt Cloud runs the job's own steps.",
            confirmLabel: "Run job",
          },
        },
      ],
      rowStatus: { label: "statusLabel", tone: "statusTone" },
      columns: [
        {
          id: "name",
          label: "Job",
          detail: { field: "description" },
          width: "minmax(220px, 2fr)",
        },
        {
          id: "schedule",
          label: "Schedule",
          mono: true,
          width: "minmax(110px, 140px)",
        },
        {
          id: "lastRunAt",
          label: "Latest run",
          format: "datetime",
          width: "minmax(108px, 120px)",
        },
        {
          id: "history",
          label: "Recent runs",
          format: "history",
          width: "151px",
        },
      ],
      rowLink: { path: "/runs?job=:id", params: { id: "id" } },
    }),
  ],
});
