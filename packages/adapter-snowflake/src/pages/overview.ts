import {
  Chart,
  Collection,
  Columns,
  definePage,
  FailureCards,
  PageHeader,
  pageArtwork,
  Section,
  StatTiles,
  SummaryList,
} from "@northgraindata/dsui-adapter-sdk";
import {
  homeFailures,
  homeMetrics,
  homeRunningQueries,
  homeSlowestQueries,
} from "../resources/home.js";
import { creditsByDay } from "../resources.js";

export const overviewPage = definePage({
  path: "/",
  render: () => [
    PageHeader({ title: "Overview", art: pageArtwork("home") }),
    FailureCards({ source: homeFailures({}) }),
    Collection({
      source: homeMetrics({}),
      content: StatTiles({ field: "tiles" }),
    }),
    Section({
      title: "Compute credits, last 30 days",
      content: Chart({
        source: creditsByDay(),
        kind: "area",
        label: "Credits",
      }),
    }),
    Columns({
      columns: [
        {
          weight: 1,
          content: SummaryList({
            title: "Running and queued",
            link: { label: "All running", path: "/queries?show=running" },
            source: homeRunningQueries({}),
          }),
        },
        {
          weight: 1,
          content: SummaryList({
            title: "Slowest queries today",
            link: { label: "All queries", path: "/queries" },
            source: homeSlowestQueries({}),
          }),
        },
      ],
    }),
  ],
});
