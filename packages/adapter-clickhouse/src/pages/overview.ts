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
  costliestPatterns,
  overviewIssues,
  overviewMetrics,
  recentErrors,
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
            title: "Running queries",
            content: Value({ field: "runningCount" }),
            description: { field: "longestNote" },
            link: { path: "/queries?tab=running", params: {} },
          }),
          Card({
            variant: "metric",
            title: "Memory",
            content: Value({ field: "memoryUsed", format: "bytes" }),
            description: { field: "memoryNote" },
            share: { field: "memoryShare" },
            link: { path: "/queries?tab=running", params: {} },
          }),
          Card({
            variant: "metric",
            title: { field: "diskTitle" },
            content: Value({ field: "diskUsedLabel" }),
            description: { field: "diskFreeLabel" },
            share: { field: "diskShare" },
            link: { path: "/storage", params: {} },
          }),
          Card({
            variant: "metric",
            title: "Replication",
            content: Value({ field: "replicationValue" }),
            description: { field: "replicationNote" },
            link: { path: "/cluster", params: {} },
          }),
        ],
      }),
    }),
    Grid({
      minColumnWidth: "md",
      content: [
        SummaryList({
          title: "Most query time",
          link: { label: "All patterns", path: "/queries?tab=grouped" },
          source: costliestPatterns(),
        }),
        SummaryList({
          title: "Recent errors",
          link: { label: "Failed queries", path: "/queries?tab=failed" },
          source: recentErrors(),
        }),
      ],
    }),
  ],
});
