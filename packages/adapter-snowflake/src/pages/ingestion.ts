import {
  definePage,
  PageHeader,
  pageArtwork,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { pausePipe, resumePipe } from "../actions.js";
import { copyHistoryPage, pipesList } from "../resources/lists.js";

export const ingestionPage = definePage({
  path: "/ingestion",
  render: ({ query }) => [
    PageHeader({ title: "Ingestion", art: pageArtwork("artifacts") }),
    Tabs({
      defaultIndex: query.get("tab") === "Pipes" ? 1 : 0,
      items: [
        {
          label: "Copy history",
          content: Table({
            source: copyHistoryPage({}),
            variant: "records",
            noun: "load",
            paged: {
              search: "Search files",
              initial: {
                ...(query.get("show") === "failed" ? { show: "failed" } : {}),
              },
              filters: [
                {
                  param: "show",
                  label: "All",
                  style: "segments",
                  options: [
                    { label: "Failed", value: "failed", tone: "unavailable" },
                  ],
                },
                { param: "table", label: "Any table", options: [] },
              ],
            },
            rowStatus: { label: "status", tone: "statusTone" },
            columns: [
              {
                id: "at",
                label: "Loaded",
                format: "datetime",
                width: "140px",
              },
              {
                id: "file",
                label: "File",
                mono: true,
                detail: { field: "error" },
                width: "minmax(220px, 1fr)",
              },
              {
                id: "table",
                label: "Into",
                detail: { field: "source" },
                width: "minmax(180px, 0.7fr)",
              },
              { id: "rows", label: "Rows", width: "90px" },
            ],
          }),
        },
        {
          label: "Pipes",
          content: Table({
            source: pipesList(),
            variant: "records",
            columns: [
              {
                id: "key",
                label: "Pipe",
                strong: true,
                detail: { field: "source" },
                width: "minmax(240px, 1fr)",
              },
              {
                id: "stateLabel",
                label: "State",
                dot: "stateTone",
                width: "180px",
              },
              { id: "pending", label: "Files waiting", width: "110px" },
            ],
            rowActions: [
              {
                label: "Resume pipe",
                icon: "play",
                action: resumePipe,
                input: { key: "key" },
                when: { field: "canResume", equals: true },
                confirmation: {
                  title: "Resume pipe?",
                  description: "It loads waiting files again.",
                },
              },
              {
                label: "Pause pipe",
                icon: "pause",
                action: pausePipe,
                input: { key: "key" },
                when: { field: "canPause", equals: true },
                confirmation: {
                  title: "Pause pipe?",
                  description:
                    "Loading stops. New files keep joining its queue.",
                },
              },
            ],
          }),
        },
      ],
    }),
  ],
});
