import {
  Callout,
  CodeBlock,
  Collection,
  CommandBar,
  definePage,
  Link,
  PageHeader,
  Stack,
  Table,
  type TableColumn,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { downloadArtifact } from "../actions/download.js";
import { art } from "../art.js";
import {
  DbtResource,
  DbtRunActions,
  DbtRunControls,
  DbtRunTimeline,
} from "../components.js";
import {
  runFailuresResource,
  runHeaderResource,
  runLogResource,
  runResultsResource,
  testHeaderResource,
  testHistoryResource,
  testSqlResource,
  testTroubleResource,
} from "../resources/details.js";
import { runFiles } from "../resources/files.js";

const result: TableColumn = {
  id: "statusLabel",
  label: "Result",
  format: "status",
  tone: "statusTone",
  width: "110px",
};

const history = (key: string) =>
  Table({
    title: "History",
    source: testHistoryResource({ key }),
    variant: "records",
    noun: "result",
    rowStatus: { label: "statusLabel", tone: "statusTone" },
    columns: [
      {
        id: "startedAt",
        label: "Started",
        format: "datetime",
        width: "minmax(150px, 1fr)",
      },
      { id: "statusLabel", label: "Result", width: "minmax(120px, 2fr)" },
      { id: "failing", label: "Failing rows", width: "110px" },
      { id: "run", label: "Run", mono: true, width: "150px" },
    ],
    rowLink: { path: "/runs/:id", params: { id: "id" } },
  });

/** `test.shop.not_null_orders_id.4e68` is named by its third part. */
const testName = (key: string) => key.split(".")[2] ?? key;

/**
 * What selects a resource and everything below it, read from its unique id.
 * dbt does not build exposures, metrics or semantic models.
 */
export function downstreamOf(key: string): string {
  const [type, , ...rest] = key.split(".");
  if (type === "source") return `source:${rest.join(".")}+`;
  // A versioned model keeps its version: `orders.v2`.
  return ["model", "seed", "snapshot"].includes(type ?? "")
    ? `${rest.join(".")}+`
    : "";
}

/** A key from the path, where `+` and `.` stay as dbt wrote them. */
const keyOf = (value: string | undefined) => value ?? "";

export const resourcePage = definePage({
  path: "/catalog/:key",
  render: ({ params, query }) => [
    DbtResource({
      resourceKey: keyOf(params.key),
      tab: query.get("tab") ?? "",
    }),
  ],
});

export const testDetailPage = definePage({
  path: "/tests/:key",
  render: ({ params, query }) => {
    const key = keyOf(params.key);
    return [
      Collection({
        source: testHeaderResource({ key }),
        content: PageHeader({
          art: art.tests,
          crumbs: [{ label: "Tests", link: "/tests" }],
          title: { field: "name" },
          facts: { field: "facts" },
          // A test is selected by its name in the manifest.
          actions: DbtRunActions({
            place: "test",
            select: testName(key),
            // A row's play button leads here with the dialog open.
            ...(query.get("run") === "dialog" ? { open: true } : {}),
          }),
        }),
      }),
      Collection({
        source: testTroubleResource({ key }),
        content: Callout({
          tone: { field: "tone" },
          title: { field: "title" },
          message: { field: "message" },
          link: { label: "Open run", path: { field: "run" } },
        }),
      }),
      Collection({
        source: testSqlResource({ key }),
        content: CodeBlock({
          label: "Find the failing rows",
          value: { field: "sql" },
          language: "sql",
        }),
      }),
      history(key),
    ];
  },
});

export const runDetailPage = definePage({
  path: "/runs/:id",
  render: ({ params, query }) => {
    const id = keyOf(params.id);
    return [
      Collection({
        source: runHeaderResource({ id }),
        content: Stack({
          gap: "md",
          content: [
            PageHeader({
              art: art.runs,
              crumbs: [{ label: "Runs", link: "/runs" }],
              title: { field: "name" },
              facts: { field: "facts" },
              actions: DbtRunControls({ runId: id }),
            }),
            CommandBar({
              command: { field: "command" },
              outcome: { field: "outcome" },
            }),
          ],
        }),
      }),
      Collection({
        source: runFailuresResource({ id }),
        content: Callout({
          title: { field: "title" },
          message: { field: "message" },
          link: { label: { field: "link" }, path: { field: "path" } },
        }),
      }),
      Tabs({
        defaultIndex: query.get("tab") === "results" ? 1 : 0,
        items: [
          { label: "Timeline", content: DbtRunTimeline({ runId: id }) },
          {
            label: "Results",
            content: Table({
              source: runResultsResource({ id }),
              variant: "records",
              noun: "result",
              paged: {
                search: "Search results",
                stacked: true,
                filters: [
                  {
                    param: "state",
                    label: "All",
                    style: "segments",
                    options: [],
                  },
                  {
                    param: "order",
                    label: "Run order",
                    style: "segments",
                    options: [{ label: "Slowest first", value: "slowest" }],
                  },
                ],
              },
              rowStatus: { label: "statusLabel", tone: "statusTone" },
              columns: [
                {
                  id: "name",
                  label: "Node",
                  detail: { field: "kind" },
                  width: "minmax(220px, 1.5fr)",
                },
                { id: "result", label: "Result", width: "minmax(220px, 2fr)" },
                { id: "took", label: "Duration", width: "90px" },
                { id: "change", label: "Change", width: "90px" },
              ],
              rowLink: { path: "", params: {}, field: "path" },
            }),
          },
          {
            label: "Log",
            content: Collection({
              source: runLogResource({ id }),
              content: CodeBlock({
                label: "dbt log",
                value: { field: "log" },
                language: "log",
              }),
            }),
          },
          {
            label: "Artifacts",
            content: Stack({
              gap: "md",
              content: [
                Table({
                  source: runFiles({ id }),
                  variant: "records",
                  noun: "file",
                  columns: [
                    {
                      id: "name",
                      label: "File",
                      mono: true,
                      detail: { field: "note" },
                      width: "minmax(220px, 1fr)",
                    },
                  ],
                  rowActions: [
                    {
                      label: "Download",
                      icon: "download",
                      action: downloadArtifact,
                      input: { name: "name", runId: "runId" },
                      download: true,
                    },
                  ],
                }),
                Link({
                  href: "/artifacts",
                  label: "The latest copy of every artifact",
                }),
              ],
            }),
          },
        ],
      }),
    ];
  },
});
