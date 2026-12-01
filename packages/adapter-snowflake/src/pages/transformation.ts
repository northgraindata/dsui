import {
  Button,
  CodeBlock,
  Collection,
  definePage,
  KeyValue,
  PageHeader,
  pageArtwork,
  Section,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import {
  executeTask,
  refreshDynamicTable,
  resumeTask,
  suspendTask,
} from "../actions.js";
import {
  dynamicTablesList,
  taskDetail,
  taskSql,
  tasksPage,
} from "../resources/lists.js";

export const transformationPage = definePage({
  path: "/transformation",
  render: ({ query }) => [
    PageHeader({ title: "Transformation", art: pageArtwork("lineage") }),
    Tabs({
      defaultIndex: query.get("tab") === "Dynamic tables" ? 1 : 0,
      items: [
        {
          label: "Tasks",
          content: Table({
            source: tasksPage({}),
            variant: "records",
            noun: "task",
            paged: {
              search: "Search tasks",
              filters: [
                { param: "graph", label: "Every task graph", options: [] },
              ],
            },
            rowStatus: { label: "state", tone: "stateTone" },
            columns: [
              {
                id: "name",
                label: "Task",
                strong: true,
                detail: { field: "detail" },
                width: "minmax(230px, 1fr)",
              },
              {
                id: "state",
                label: "State",
                detail: { field: "last" },
                width: "170px",
              },
              {
                id: "history",
                label: "Recent runs",
                format: "history",
                width: "130px",
              },
            ],
            rowLink: { path: "/transformation/:key", params: { key: "id" } },
            rowActions: [
              {
                label: "Run now",
                icon: "play",
                action: executeTask,
                input: { key: "key" },
              },
              {
                label: "Resume",
                icon: "play",
                action: resumeTask,
                input: { key: "key" },
                when: { field: "canResume", equals: true },
              },
              {
                label: "Suspend",
                icon: "pause",
                action: suspendTask,
                input: { key: "key" },
                when: { field: "canSuspend", equals: true },
              },
            ],
          }),
        },
        {
          label: "Dynamic tables",
          content: Table({
            source: dynamicTablesList(),
            variant: "records",
            rowStatus: { label: "stateLabel", tone: "stateTone" },
            columns: [
              {
                id: "name",
                label: "Dynamic table",
                strong: true,
                detail: { field: "detail" },
                width: "minmax(240px, 1fr)",
              },
              {
                id: "stateLabel",
                label: "Last refresh",
                detail: { field: "last" },
                width: "170px",
              },
              {
                id: "history",
                label: "Recent refreshes",
                format: "history",
                width: "130px",
              },
            ],
            rowActions: [
              {
                label: "Refresh dynamic table",
                icon: "refresh",
                action: refreshDynamicTable,
                input: { key: "key" },
                confirmation: {
                  title: "Refresh dynamic table?",
                  description:
                    "Runs a refresh on its warehouse, which uses credits.",
                },
              },
            ],
          }),
        },
      ],
    }),
  ],
});

export const taskPage = definePage({
  path: "/transformation/:key",
  render: ({ params }) => {
    const key = params.key ?? "";
    const decoded = decodeURIComponent(key);
    const detail = taskDetail({ key });
    return [
      PageHeader({
        title: decoded.split(".").pop() ?? decoded,
        art: pageArtwork("lineage"),
        variant: "detail",
        crumbs: [{ label: "Transformation", link: "/transformation" }],
        actions: [
          Button({
            label: "Run now",
            icon: "play",
            action: executeTask({ key: decoded }),
          }),
        ],
      }),
      KeyValue({ title: "Details", source: detail }),
      Section({
        title: "SQL",
        content: Collection({
          source: taskSql({ key }),
          content: CodeBlock({
            label: "Definition",
            value: { field: "sql" },
            language: "sql",
          }),
        }),
      }),
    ];
  },
});
