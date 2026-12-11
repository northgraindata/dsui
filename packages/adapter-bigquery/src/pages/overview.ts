import {
  Collection,
  Columns,
  definePage,
  FailureCards,
  HourlyBars,
  PageHeader,
  pageArtwork,
  StatTiles,
  SummaryList,
} from "@northgraindata/dsui-adapter-sdk";
import { staleTables } from "../resources/history.js";
import {
  homeFailures,
  homeHours,
  homeRunning,
  homeSlowest,
  homeTiles,
} from "../resources/overview.js";

export const homePage = definePage({
  path: "/",
  render: () => [
    PageHeader({ title: "Overview", art: pageArtwork("home") }),
    FailureCards({ source: homeFailures({}) }),
    Collection({
      source: homeTiles({}),
      content: StatTiles({ field: "tiles" }),
    }),
    Columns({
      columns: [
        {
          weight: 5,
          content: HourlyBars({
            title: "Queries per hour",
            source: homeHours({}),
          }),
        },
        {
          weight: 3,
          content: SummaryList({
            title: "Running and pending",
            link: { label: "All running", path: "/queries?show=running" },
            source: homeRunning({}),
          }),
        },
      ],
    }),
    Columns({
      columns: [
        {
          weight: 1,
          content: SummaryList({
            title: "Slowest queries today",
            link: { label: "All queries", path: "/queries" },
            source: homeSlowest({}),
          }),
        },
        {
          weight: 1,
          content: SummaryList({
            title: "Tables that are behind",
            link: { label: "Catalog", path: "/catalog" },
            source: staleTables({}),
          }),
        },
      ],
    }),
  ],
});
