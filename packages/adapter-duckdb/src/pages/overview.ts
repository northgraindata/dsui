import {
  Card,
  definePage,
  FailureCards,
  Grid,
  PageHeader,
  pageArtwork,
  Resource,
  SummaryList,
  Value,
} from "@northgraindata/dsui-adapter-sdk";
import {
  queryFailureCards,
  queryOverview,
  slowestQuerySummary,
} from "../resources/history.js";

export const overviewPage = definePage({
  path: "/",
  render: () => [
    PageHeader({ title: "Overview", art: pageArtwork("home") }),
    FailureCards({ source: queryFailureCards() }),
    Resource({
      source: queryOverview(),
      content: Grid({
        minColumnWidth: "sm",
        content: [
          Card({
            variant: "metric",
            title: "Memory",
            content: Value({ field: "memory", format: "bytes" }),
            description: { field: "memoryLimitLabel" },
            share: { field: "memoryShare" },
            link: { path: "/storage", params: {} },
          }),
          Card({
            variant: "metric",
            title: "On disk",
            content: Value({ field: "onDisk", format: "bytes" }),
            description: { field: "walLabel" },
            link: { path: "/storage", params: {} },
          }),
          Card({
            variant: "metric",
            title: "Spilled to disk",
            content: Value({ field: "spilled", format: "bytes" }),
            description: "in temporary files now",
            link: { path: "/storage", params: {} },
          }),
        ],
      }),
    }),
    SummaryList({
      title: "Slowest queries",
      link: { label: "All queries", path: "/activity" },
      source: slowestQuerySummary(),
    }),
  ],
});
