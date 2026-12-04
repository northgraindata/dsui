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
  costliestStatements,
  longestSessions,
  overviewIssues,
  overviewMetrics,
} from "../resources/overview.js";

export const overviewPage = definePage({
  path: "/",
  render: () => [
    PageHeader({ title: "Overview", art: pageArtwork("home") }),
    FailureCards({ source: overviewIssues() }),
    Resource({
      source: overviewMetrics(),
      content: Grid({
        minColumnWidth: "sm",
        content: [
          Card({
            variant: "metric",
            title: "Connections",
            content: Value({ field: "connections" }),
            description: { field: "connectionsNote" },
            share: { field: "connectionsShare" },
            link: { path: "/queries", params: {} },
          }),
          Card({
            variant: "metric",
            title: "Cache hit",
            content: Value({ field: "cacheHitLabel" }),
            description: "of blocks found in memory",
            link: { path: "/queries?tab=statements", params: {} },
          }),
          Card({
            variant: "metric",
            title: "On disk",
            content: Value({ field: "diskBytes", format: "bytes" }),
            description: { field: "diskNote" },
            link: { path: "/storage", params: {} },
          }),
          Card({
            variant: "metric",
            title: "Oldest transaction",
            content: Value({
              field: "oldestTxSince",
              format: "duration",
              fallback: "None",
            }),
            description: { field: "oldestTxNote" },
            link: { path: "/queries", params: {} },
          }),
        ],
      }),
    }),
    Grid({
      minColumnWidth: "md",
      content: [
        SummaryList({
          title: "Longest running now",
          link: { label: "All running", path: "/queries" },
          source: longestSessions(),
        }),
        SummaryList({
          title: "Most server time",
          link: { label: "All statements", path: "/queries?tab=statements" },
          source: costliestStatements(),
        }),
      ],
    }),
  ],
});
