import {
  Button,
  CodeBlock,
  Collection,
  definePage,
  PageHeader,
  RunGrid,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { clearDagRun, terminateDagRun, triggerDag } from "../actions/dags.js";
import { clearTask } from "../actions/tasks.js";
import { art } from "../art.js";
import { confirmations } from "../confirmations.js";
import { dagGrid } from "../resources/dag-grid.js";
import { dagAssets, dagCode } from "../resources/dag-page.js";
import { dagOverview, taskLog } from "../resources/runs.js";
import { activityTable } from "./activity.js";

/** Query-string parsers treat `+` as a space, but Airflow uses it in run IDs. */
export function normalizeDagRunId(value: string | null): string | undefined {
  return value?.replaceAll(" ", "+") || undefined;
}

const runActions = {
  terminateRun: {
    label: "Terminate run",
    icon: "stop",
    variant: "danger" as const,
    action: terminateDagRun,
    input: { dagId: "dagId", dagRunId: "dagRunId" },
    confirmation: {
      title: "Terminate run {dagRunId}?",
      description: "The run is marked as failed.",
      confirmLabel: "Terminate run",
    },
  },
  clearRun: {
    label: "Clear run",
    icon: "retry",
    action: clearDagRun,
    input: { dagId: "dagId", dagRunId: "dagRunId" },
    confirmation: {
      title: "Clear run {dagRunId}?",
      description: "Airflow runs every task of this run again.",
      confirmLabel: "Clear run",
    },
  },
  clearTask: {
    label: "Clear task",
    icon: "retry",
    action: clearTask,
    input: {
      dagId: "dagId",
      dagRunId: "dagRunId",
      taskId: "taskId",
      mapIndex: "mapIndex",
    },
    confirmation: {
      title: "Clear task {name}?",
      description: "Airflow runs this task again.",
      confirmLabel: "Clear task",
    },
  },
};

function header(dagId: string) {
  return PageHeader({
    art: art.dags,
    crumbs: [{ label: "DAGs", link: "/dags" }],
    title: { field: "name" },
    description: { field: "description" },
    facts: { field: "facts" },
    actions: [
      // Only the action that applies to the DAG's current state is offered.
      Button({
        label: { field: "pauseToggle.label" },
        icon: { field: "pauseToggle.icon" },
        variant: "secondary",
        action: { field: "pauseToggle.action" },
        confirmation: { field: "pauseToggle.confirmation" },
      }),
      Button({
        label: "Trigger",
        icon: "bolt",
        variant: "primary",
        action: triggerDag({ dagId, conf: {} }),
        confirmation: confirmations.trigger,
        successLink: {
          path: "/dags/:dagId?runId=:dagRunId",
          params: { dagId: "dagId", dagRunId: "dagRunId" },
        },
      }),
    ],
  });
}

function runGrid(dagId: string, view: "history" | "graph", run?: string) {
  return RunGrid({
    source: dagGrid({ dagId }),
    view,
    ...(run ? { run } : {}),
    ...(view === "history" ? { links: dagAssets({ dagId }) } : {}),
    logResourceId: taskLog.id,
    actions: runActions,
  });
}

const TABS = ["overview", "graph", "code", "activity"] as const;

export const dagDetailPage = definePage({
  path: "/dags/:dagId",
  render: ({ params, query }) => {
    const dagId = params.dagId;
    const asked = TABS.indexOf(query.get("tab") as (typeof TABS)[number]);
    const run = normalizeDagRunId(query.get("runId"));
    const base = `/dags/${encodeURIComponent(dagId)}`;
    return [
      Collection({
        source: dagOverview({ dagId }),
        content: [
          header(dagId),
          Tabs({
            defaultIndex: Math.max(0, asked),
            items: [
              {
                label: "Overview",
                link: base,
                content: runGrid(dagId, "history", run),
              },
              {
                label: "Graph",
                link: `${base}?tab=graph`,
                content: runGrid(dagId, "graph", run),
              },
              {
                label: "Code",
                link: `${base}?tab=code`,
                content: Collection({
                  source: dagCode({ dagId }),
                  content: CodeBlock({
                    variant: "file",
                    label: { field: "path" },
                    value: { field: "content" },
                    facts: { field: "facts" },
                    language: "python",
                  }),
                }),
              },
              {
                label: "Activity",
                link: `${base}?tab=activity`,
                content: activityTable(dagId),
              },
            ],
          }),
        ],
      }),
    ];
  },
});
