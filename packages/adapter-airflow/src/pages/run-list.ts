import {
  definePage,
  PageHeader,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { retryDagRun, terminateDagRun } from "../actions/dags.js";
import { art } from "../art.js";
import { RUN_TYPES, runs } from "../resources/run-list.js";
import { DAG_RUN_STATES } from "../states.js";
import { initialFilters } from "./initial-filters.js";

/** Terminating applies while a run waits and while it runs. */
const terminate = (state: "running" | "queued") => ({
  label: "Terminate",
  icon: "stop",
  variant: "danger" as const,
  action: terminateDagRun,
  input: { dagId: "dagId", dagRunId: "dagRunId" },
  when: { field: "state", equals: state },
  confirmation: {
    title: "Terminate this run of {dagId}?",
    description: "The run is marked as failed.",
    confirmLabel: "Terminate run",
  },
});

export const runListPage = definePage({
  path: "/runs",
  render: ({ query }) => [
    PageHeader({ title: "Runs", art: art.runs }),
    Table({
      source: runs({}),
      variant: "records",
      noun: "run",
      paged: {
        search: "Search by DAG ID",
        initial: initialFilters(query, { state: DAG_RUN_STATES }),
        filters: [
          {
            param: "state",
            label: "All",
            style: "segments",
            options: [
              { label: "Running", value: "running", tone: "info" },
              { label: "Failed", value: "failed", tone: "unavailable" },
              { label: "Queued", value: "queued", tone: "queued" },
              { label: "Success", value: "success", tone: "healthy" },
            ],
          },
          {
            param: "type",
            label: "All run types",
            options: ["scheduled", "manual", "backfill", "asset_triggered"].map(
              (value) => ({ value, label: RUN_TYPES[value] ?? value }),
            ),
          },
          {
            param: "range",
            label: "Last 24 hours",
            options: [
              { label: "Last 7 days", value: "7d" },
              { label: "Last 30 days", value: "30d" },
            ],
          },
        ],
      },
      columns: [
        {
          id: "stateLabel",
          label: "State",
          format: "status",
          tone: "stateTone",
          width: "100px",
        },
        {
          id: "dagId",
          label: "DAG",
          strong: true,
          width: "minmax(180px, 1fr)",
        },
        { id: "typeLabel", label: "Type", width: "80px" },
        {
          id: "startedAt",
          label: "Started",
          format: "datetime",
          width: "130px",
        },
        {
          id: "duration",
          label: "Duration",
          format: "bar",
          tone: "stateTone",
          width: "minmax(150px, 0.8fr)",
        },
      ],
      rowLink: { path: "/dags/:dagId", params: { dagId: "dagId" } },
      rowActions: [
        {
          label: "Retry",
          icon: "retry",
          action: retryDagRun,
          input: { dagId: "dagId", dagRunId: "dagRunId" },
          when: { field: "state", equals: "failed" },
          confirmation: {
            title: "Retry the failed tasks of {dagId}?",
            description:
              "Clears only the failed task instances, so Airflow runs them again.",
            confirmLabel: "Retry failed tasks",
          },
        },
        terminate("running"),
        terminate("queued"),
      ],
    }),
  ],
});
