import {
  Button,
  CapacityCards,
  Collection,
  Columns,
  definePage,
  FailureCards,
  KeyValue,
  PageHeader,
  pageArtwork,
  Section,
  Stack,
  SummaryList,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import {
  cancelBackfill,
  launchJob,
  materializeAsset,
  reloadLocation,
  startSchedule,
  startSensor,
  stopSchedule,
  stopSensor,
  terminateRun,
} from "./actions.js";
import { AssetGraph } from "./components/asset-graph.js";
import { RunTimeline } from "./components/run-timeline-def.js";
import {
  homeAssets,
  homeFailures,
  homeHealth,
  homePools,
  homeRunning,
  homeTimeline,
} from "./resources/home.js";
import {
  assetsPage as assetsListPage,
  automationPage as automationListPage,
  backfillsPage,
  codeLocationsList,
  concurrencyList,
  daemonsList,
  jobsPage as jobsListPage,
  runsPage as runsListPage,
} from "./resources/lists.js";
import {
  assetChecks,
  assetDetails,
  assetDownstream,
  assetGraph,
  assetHistory,
  assetJobs,
  assetLineage,
  type assets,
  assetUpstream,
  jobAssets,
  jobDetails,
  jobGraph,
  jobRuns,
  runAssets,
  runDetails,
  runGraph,
  runLogs,
} from "./resources.js";

const assetRoute = "/assets/:id";
const assetLink = { path: assetRoute, params: { id: "id" } };
const runLink = { path: "/runs/:runId", params: { runId: "runId" } };
const jobRoute = "/jobs/:repositoryLocationName/:repositoryName/:name";
const jobParams = {
  repositoryLocationName: "repositoryLocationName",
  repositoryName: "repositoryName",
  name: "name",
};
const materializeNode = {
  label: "Materialize",
  action: materializeAsset,
  input: { id: "id" },
  when: { field: "materializable", equals: true },
};

function assetsTable(
  source:
    | ReturnType<typeof assets>
    | ReturnType<typeof assetUpstream>
    | ReturnType<typeof assetDownstream>
    | ReturnType<typeof jobAssets>
    | ReturnType<typeof runAssets>,
) {
  return Table({
    source,
    variant: "records",
    noun: "asset",
    searchable: true,
    pageSize: 25,
    columns: [
      { id: "name", label: "Asset", strong: true, width: "minmax(180px, 2fr)" },
      { id: "group", label: "Group", width: "120px" },
      {
        id: "status",
        label: "Status",
        format: "status",
        tone: "statusTone",
        width: "140px",
      },
      { id: "materializedAt", label: "Last materialized", width: "150px" },
      { id: "checks", label: "Checks", width: "120px" },
      { id: "ownerNames", label: "Owners", width: "140px" },
    ],
    rowLink: assetLink,
    rowActions: [
      {
        label: "Materialize",
        icon: "play",
        action: materializeAsset,
        input: { id: "id" },
        when: { field: "materializable", equals: true },
        successLink: runLink,
      },
    ],
  });
}

function jobsTable(source: ReturnType<typeof assetJobs>) {
  return Table({
    source,
    variant: "records",
    noun: "job",
    searchable: true,
    pageSize: 25,
    columns: [
      { id: "name", label: "Job", strong: true, width: "minmax(180px, 2fr)" },
      { id: "repositoryLocationName", label: "Location", width: "140px" },
      {
        id: "latestStatus",
        label: "Latest run",
        format: "status",
        tone: "latestStatusTone",
        width: "120px",
      },
      { id: "lastRun", label: "Started", width: "140px" },
    ],
    rowLink: { path: jobRoute, params: jobParams },
    rowActions: [
      {
        label: "Launch run",
        icon: "play",
        variant: "primary",
        action: launchJob,
        input: jobParams,
        successLink: runLink,
      },
    ],
  });
}

function runsTable(source: ReturnType<typeof jobRuns>) {
  return Table({
    source,
    variant: "records",
    noun: "run",
    pageSize: 25,
    columns: [
      {
        id: "status",
        label: "Status",
        format: "status",
        tone: "statusTone",
        width: "110px",
      },
      {
        id: "jobName",
        label: "Job",
        strong: true,
        width: "minmax(180px, 2fr)",
      },
      { id: "runId", label: "Run ID", mono: true, width: "120px" },
      { id: "startedAt", label: "Started", width: "150px" },
      { id: "duration", label: "Duration", width: "100px" },
    ],
    rowLink: runLink,
    rowActions: [
      {
        label: "Terminate",
        icon: "stop",
        variant: "danger",
        action: terminateRun,
        input: { runId: "runId" },
        when: { field: "status", equals: "STARTED" },
        confirmation: {
          title: "Terminate this run?",
          description: "Dagster will stop the in-progress job run.",
          confirmLabel: "Terminate",
        },
      },
    ],
  });
}

export const overviewPage = definePage({
  path: "/",
  render: () => [
    Collection({
      source: homeHealth(),
      content: PageHeader({
        title: "Overview",
        art: pageArtwork("home"),
        facts: { field: "facts" },
      }),
    }),
    FailureCards({ source: homeFailures() }),
    RunTimeline({ source: homeTimeline() }),
    Columns({
      columns: [
        {
          weight: 5,
          content: SummaryList({
            title: "Running and queued",
            source: homeRunning(),
            link: { label: "View all", path: "/runs?state=running" },
          }),
        },
        {
          weight: 3,
          content: Stack({
            gap: "md",
            content: [
              SummaryList({
                title: "Assets",
                source: homeAssets(),
                link: { label: "Lineage", path: "/lineage" },
              }),
              SummaryList({
                title: "Concurrency pools",
                source: homePools(),
                link: { label: "Manage", path: "/deployment?tab=Concurrency" },
              }),
            ],
          }),
        },
      ],
    }),
  ],
});

export const runsPage = definePage({
  path: "/runs",
  render: ({ query }) => [
    PageHeader({ title: "Runs", art: pageArtwork("runs") }),
    Tabs({
      items: [
        {
          label: "Runs",
          content: Table({
            source: runsListPage({}),
            variant: "records",
            noun: "run",
            paged: {
              search: "Search by job or run ID",
              initial: {
                ...(query.get("state")
                  ? { state: query.get("state") ?? "" }
                  : {}),
              },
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
                id: "statusLabel",
                label: "State",
                format: "status",
                tone: "statusTone",
                width: "105px",
              },
              {
                id: "jobName",
                label: "Job",
                strong: true,
                width: "minmax(180px, 2fr)",
              },
              { id: "shortId", label: "Run", mono: true, width: "100px" },
              {
                id: "startedAt",
                label: "Started",
                format: "datetime",
                width: "140px",
              },
              {
                id: "duration",
                label: "Duration",
                format: "duration",
                width: "100px",
              },
            ],
            rowLink: runLink,
            rowActions: [
              {
                label: "Terminate",
                icon: "stop",
                variant: "danger",
                action: terminateRun,
                input: { runId: "runId" },
                when: { field: "status", equals: "STARTED" },
                confirmation: {
                  title: "Terminate this run?",
                  description: "Dagster will stop the in-progress job run.",
                  confirmLabel: "Terminate",
                },
              },
            ],
          }),
        },
        {
          label: "Backfills",
          content: Table({
            source: backfillsPage({}),
            variant: "records",
            noun: "backfill",
            paged: {
              search: "Search backfills",
              filters: [{ param: "status", label: "Any status", options: [] }],
            },
            columns: [
              {
                id: "statusLabel",
                label: "Status",
                format: "status",
                tone: "statusTone",
                width: "110px",
              },
              { id: "id", label: "Backfill", mono: true, width: "120px" },
              {
                id: "assets",
                label: "Assets",
                strong: true,
                width: "minmax(200px, 2fr)",
              },
              { id: "partitions", label: "Partitions", width: "100px" },
              {
                id: "createdAt",
                label: "Created",
                format: "datetime",
                width: "140px",
              },
            ],
            rowActions: [
              {
                label: "Cancel",
                icon: "stop",
                variant: "danger",
                action: cancelBackfill,
                input: { id: "id" },
                when: { field: "cancelable", equals: true },
                confirmation: {
                  title: "Cancel backfill {id}?",
                  description:
                    "No more runs are launched, and runs in progress are terminated.",
                  confirmLabel: "Cancel backfill",
                },
              },
            ],
          }),
        },
      ],
    }),
  ],
});

export const lineagePage = definePage({
  path: "/lineage",
  render: () => [
    PageHeader({
      title: "Lineage",
      art: pageArtwork("lineage"),
      description:
        "Every asset by dependency, framed by group and tagged with its kinds. Hover to trace upstream and downstream.",
    }),
    AssetGraph({
      source: assetGraph(),
      rowLink: assetLink,
      nodeAction: materializeNode,
      emptyMessage: "This Dagster instance defines no assets.",
    }),
  ],
});

export const assetsPage = definePage({
  path: "/assets",
  render: ({ query }) => [
    PageHeader({ title: "Assets", art: pageArtwork("assets") }),
    Table({
      source: assetsListPage({}),
      variant: "records",
      noun: "asset",
      paged: {
        stacked: true,
        search: "Search by asset key",
        initial: {
          ...(query.get("state") ? { state: query.get("state") ?? "" } : {}),
          ...(query.get("group") ? { group: query.get("group") ?? "" } : {}),
        },
        filters: [
          {
            param: "state",
            label: "All",
            style: "segments",
            options: [
              { label: "Failed", value: "failed", tone: "unavailable" },
              { label: "Failing checks", value: "checks", tone: "warning" },
              { label: "Stale", value: "stale", tone: "warning" },
              { label: "Never materialized", value: "never", tone: "muted" },
              { label: "Materializing", value: "materializing", tone: "info" },
              { label: "Materialized", value: "fresh", tone: "healthy" },
            ],
          },
          { param: "group", label: "All groups", options: [] },
          { param: "kind", label: "All kinds", options: [] },
          { param: "location", label: "All code locations", options: [] },
          { param: "owner", label: "All owners", options: [] },
        ],
      },
      rowStatus: { label: "status", tone: "statusTone" },
      columns: [
        {
          id: "name",
          label: "Asset",
          strong: true,
          detail: { field: "group" },
          width: "minmax(220px, 2fr)",
        },
        {
          id: "kindBadges",
          label: "Kinds",
          tags: { field: "kindBadges", filter: "kind" },
          width: "minmax(180px, 1.4fr)",
        },
        {
          id: "materializedAt",
          label: "Last materialized",
          format: "datetime",
          width: "145px",
        },
        {
          id: "checks",
          label: "Checks",
          dot: "checksTone",
          width: "120px",
        },
        { id: "partitions", label: "Partitions", width: "110px" },
      ],
      rowLink: assetLink,
      rowActions: [
        {
          label: "Materialize",
          icon: "play",
          action: materializeAsset,
          input: { id: "id" },
          when: { field: "materializable", equals: true },
          successLink: runLink,
        },
      ],
    }),
  ],
});

export const assetPage = definePage({
  path: assetRoute,
  render: ({ params }) => {
    const input = { id: params.id };
    return [
      Collection({
        source: assetDetails(input),
        content: [
          PageHeader({
            title: { field: "name" },
            description: { field: "description" },
            variant: "detail",
            crumbs: [{ label: "Assets", link: "/assets" }],
            icon: "layers",
            badge: {
              label: { field: "status" },
              tone: { field: "statusTone" },
            },
            actions: [
              Button({
                label: "Materialize",
                icon: "play",
                variant: "primary",
                action: materializeAsset(input),
                successLink: runLink,
              }),
            ],
          }),
          Tabs({
            items: [
              {
                label: "Lineage",
                content: AssetGraph({
                  source: assetLineage(input),
                  rowLink: assetLink,
                  nodeAction: materializeNode,
                }),
              },
              {
                label: "Dependencies",
                content: Stack({
                  gap: "md",
                  content: [
                    Section({
                      title: "Upstream assets",
                      description: "Assets this asset depends on.",
                      content: assetsTable(assetUpstream(input)),
                    }),
                    Section({
                      title: "Downstream assets",
                      description: "Assets that depend on this asset.",
                      content: assetsTable(assetDownstream(input)),
                    }),
                  ],
                }),
              },
              {
                label: "Checks",
                content: Table({
                  source: assetChecks(input),
                  variant: "records",
                  noun: "check",
                  columns: [
                    {
                      id: "name",
                      label: "Check",
                      strong: true,
                      width: "minmax(180px, 2fr)",
                    },
                    {
                      id: "result",
                      label: "Latest result",
                      format: "status",
                      tone: "resultTone",
                      width: "130px",
                    },
                    { id: "description", label: "Description" },
                    { id: "blocking", label: "Blocking", width: "90px" },
                    { id: "executedAt", label: "Executed", width: "145px" },
                  ],
                  rowLink: runLink,
                }),
              },
              {
                label: "Materializations",
                content: Table({
                  source: assetHistory(input),
                  variant: "records",
                  noun: "materialization",
                  pageSize: 25,
                  columns: [
                    {
                      id: "materializedAt",
                      label: "Materialized",
                      width: "160px",
                    },
                    { id: "ago", label: "Age", width: "100px" },
                    {
                      id: "runId",
                      label: "Run ID",
                      mono: true,
                      width: "140px",
                    },
                    { id: "stepKey", label: "Step", mono: true },
                  ],
                  rowLink: runLink,
                }),
              },
              { label: "Jobs", content: jobsTable(assetJobs(input)) },
              {
                label: "Details",
                content: KeyValue({
                  title: "Asset details",
                  source: assetDetails(input),
                }),
              },
            ],
          }),
        ],
      }),
    ];
  },
});

export const jobsPage = definePage({
  path: "/jobs",
  render: () => [
    PageHeader({ title: "Jobs", art: pageArtwork("jobs") }),
    Table({
      source: jobsListPage({}),
      variant: "records",
      noun: "job",
      paged: {
        search: "Search jobs",
        filters: [
          { param: "location", label: "All code locations", options: [] },
        ],
      },
      columns: [
        {
          id: "name",
          label: "Job",
          strong: true,
          detail: { field: "description" },
          width: "minmax(220px, 2fr)",
        },
        { id: "triggeredBy", label: "Triggered by", width: "160px" },
        {
          id: "latestAt",
          label: "Latest run",
          format: "datetime",
          detail: { field: "latestStatus", tone: "latestTone" },
          width: "140px",
        },
        {
          id: "history",
          label: "Recent runs",
          format: "history",
          width: "170px",
        },
      ],
      rowLink: { path: jobRoute, params: jobParams },
      rowActions: [
        {
          label: "Launch run",
          icon: "play",
          variant: "primary",
          action: launchJob,
          input: jobParams,
          successLink: runLink,
        },
      ],
    }),
  ],
});

export const jobPage = definePage({
  path: jobRoute,
  render: ({ params }) => {
    const input = {
      repositoryLocationName: params.repositoryLocationName,
      repositoryName: params.repositoryName,
      name: params.name,
    };
    return [
      Collection({
        source: jobDetails(input),
        content: [
          PageHeader({
            title: { field: "name" },
            description: { field: "description" },
            variant: "detail",
            crumbs: [{ label: "Jobs", link: "/jobs" }],
            icon: "grid",
            actions: [
              Button({
                label: "Launch run",
                icon: "play",
                variant: "primary",
                action: launchJob(input),
                successLink: runLink,
              }),
            ],
          }),
          Tabs({
            items: [
              {
                label: "Lineage",
                content: AssetGraph({
                  source: jobGraph(input),
                  rowLink: assetLink,
                  nodeAction: materializeNode,
                  noun: "node",
                  emptyMessage: "This job has no ops or assets.",
                }),
              },
              { label: "Assets", content: assetsTable(jobAssets(input)) },
              { label: "Runs", content: runsTable(jobRuns(input)) },
              {
                label: "Details",
                content: KeyValue({
                  title: "Job details",
                  source: jobDetails(input),
                }),
              },
            ],
          }),
        ],
      }),
    ];
  },
});

export const runPage = definePage({
  path: "/runs/:runId",
  render: ({ params }) => {
    const input = { runId: params.runId };
    return [
      Collection({
        source: runDetails(input),
        content: [
          PageHeader({
            title: { field: "jobName" },
            description: { field: "runId" },
            variant: "detail",
            crumbs: [{ label: "Runs", link: "/runs" }],
            icon: "activity",
            badge: {
              label: { field: "status" },
              tone: { field: "statusTone" },
            },
            actions: [
              Button({
                label: "Terminate",
                icon: "stop",
                variant: "danger",
                action: terminateRun(input),
                confirmation: {
                  title: "Terminate this run?",
                  description: "Dagster will stop the in-progress job run.",
                  confirmLabel: "Terminate",
                },
              }),
            ],
          }),
          Tabs({
            items: [
              {
                label: "Graph",
                content: AssetGraph({
                  source: runGraph(input),
                  noun: "step",
                  emptyMessage: "No step graph was recorded for this run.",
                }),
              },
              { label: "Assets", content: assetsTable(runAssets(input)) },
              {
                label: "Logs",
                content: Table({
                  source: runLogs(input),
                  variant: "records",
                  noun: "event",
                  searchable: true,
                  pageSize: 50,
                  columns: [
                    {
                      id: "timestamp",
                      label: "Time",
                      mono: true,
                      width: "160px",
                    },
                    { id: "level", label: "Level", width: "90px" },
                    {
                      id: "stepKey",
                      label: "Step",
                      mono: true,
                      width: "160px",
                    },
                    {
                      id: "message",
                      label: "Message",
                      width: "minmax(260px, 3fr)",
                    },
                  ],
                }),
              },
              {
                label: "Details",
                content: KeyValue({
                  title: "Run details",
                  source: runDetails(input),
                }),
              },
            ],
          }),
        ],
      }),
    ];
  },
});

export const automationPage = definePage({
  path: "/automation",
  render: ({ query }) => [
    PageHeader({ title: "Automation", art: pageArtwork("automation") }),
    Table({
      source: automationListPage({}),
      variant: "records",
      noun: "automation",
      paged: {
        search: "Search name or target",
        initial: {
          ...(query.get("state") ? { state: query.get("state") ?? "" } : {}),
        },
        filters: [
          {
            param: "kind",
            label: "Schedules",
            style: "segments",
            options: [
              { label: "Schedules", value: "schedule" },
              { label: "Sensors", value: "sensor" },
            ],
          },
          { param: "state", label: "Any status", options: [] },
          { param: "location", label: "All code locations", options: [] },
        ],
      },
      columns: [
        {
          id: "statusLabel",
          label: "Status",
          format: "status",
          tone: "statusTone",
          width: "105px",
        },
        {
          id: "name",
          label: "Name",
          strong: true,
          detail: { field: "target" },
          width: "minmax(200px, 2fr)",
        },
        { id: "detail", label: "Trigger", mono: true, width: "130px" },
        {
          id: "lastTickAt",
          label: "Last tick",
          format: "datetime",
          detail: { field: "lastTickStatus" },
          width: "145px",
        },
        {
          id: "nextTickAt",
          label: "Next tick",
          format: "datetime",
          width: "145px",
        },
      ],
      rowActions: [
        {
          label: "Start schedule",
          icon: "play",
          action: startSchedule,
          input: {
            repositoryLocationName: "repositoryLocationName",
            repositoryName: "repositoryName",
            name: "name",
            stateId: "stateId",
          },
          when: { field: "running", equals: false },
          confirmation: {
            title: "Start {name}?",
            description: "It starts launching runs at its next scheduled time.",
            confirmLabel: "Start",
          },
        },
        {
          label: "Stop schedule",
          icon: "pause",
          action: stopSchedule,
          input: {
            repositoryLocationName: "repositoryLocationName",
            repositoryName: "repositoryName",
            name: "name",
            stateId: "stateId",
          },
          when: { field: "running", equals: true },
          confirmation: {
            title: "Stop {name}?",
            description:
              "It stops launching runs. Runs already launched continue.",
            confirmLabel: "Stop",
          },
        },
        {
          label: "Start sensor",
          icon: "play",
          action: startSensor,
          input: {
            repositoryLocationName: "repositoryLocationName",
            repositoryName: "repositoryName",
            name: "name",
            stateId: "stateId",
          },
          when: { field: "kind", equals: "sensor" },
        },
        {
          label: "Stop sensor",
          icon: "pause",
          action: stopSensor,
          input: {
            repositoryLocationName: "repositoryLocationName",
            repositoryName: "repositoryName",
            name: "name",
            stateId: "stateId",
          },
          when: { field: "kind", equals: "sensor" },
        },
      ],
    }),
  ],
});

export const deploymentPage = definePage({
  path: "/deployment",
  render: () => [
    PageHeader({ title: "Deployment", art: pageArtwork("deployment") }),
    Tabs({
      items: [
        {
          label: "Code locations",
          content: Table({
            source: codeLocationsList(),
            variant: "records",
            noun: "code location",
            columns: [
              {
                id: "status",
                label: "Status",
                format: "status",
                tone: "tone",
                width: "130px",
              },
              {
                id: "name",
                label: "Location",
                strong: true,
                detail: { field: "error" },
                width: "minmax(200px, 2fr)",
              },
              { id: "definitions", label: "Definitions", width: "220px" },
              {
                id: "updatedAt",
                label: "Updated",
                format: "datetime",
                width: "145px",
              },
            ],
            rowActions: [
              {
                label: "Reload",
                icon: "retry",
                action: reloadLocation,
                input: { name: "name" },
                confirmation: {
                  title: "Reload {name}?",
                  description:
                    "Dagster loads the definitions again from the code server.",
                  confirmLabel: "Reload",
                },
              },
            ],
          }),
        },
        {
          label: "Daemons",
          content: Table({
            source: daemonsList(),
            variant: "records",
            noun: "daemon",
            columns: [
              {
                id: "status",
                label: "Status",
                format: "status",
                tone: "tone",
                width: "120px",
              },
              {
                id: "daemonType",
                label: "Daemon",
                strong: true,
                width: "minmax(200px, 2fr)",
              },
              {
                id: "lastHeartbeat",
                label: "Last heartbeat",
                format: "datetime",
                seconds: true,
                width: "160px",
              },
            ],
          }),
        },
        {
          label: "Concurrency",
          content: CapacityCards({ source: concurrencyList() }),
        },
      ],
    }),
  ],
});
