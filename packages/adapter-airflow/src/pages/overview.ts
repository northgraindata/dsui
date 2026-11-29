import {
  Collection,
  Columns,
  definePage,
  FailureCards,
  HourlyBars,
  PageHeader,
  SummaryList,
} from "@northgraindata/dsui-adapter-sdk";
import { retryDagRun } from "../actions/dags.js";
import { art } from "../art.js";
import {
  homeChanges,
  homeFailures,
  homeHealth,
  homeHours,
  homePools,
  homeRunning,
} from "../resources/home.js";

export const overviewPage = definePage({
  path: "/",
  render: () => [
    Collection({
      source: homeHealth(),
      content: PageHeader({
        title: "Overview",
        art: art.home,
        facts: { field: "facts" },
      }),
    }),
    FailureCards({
      source: homeFailures(),
      action: {
        label: "Retry",
        icon: "retry",
        action: retryDagRun,
        input: { dagId: "dagId", dagRunId: "dagRunId" },
        confirmation: {
          title: "Retry the failed tasks of {dagId}?",
          description:
            "Clears only the failed task instances of the latest failed run, so Airflow runs them again.",
          confirmLabel: "Retry failed tasks",
        },
      },
    }),
    Columns({
      columns: [
        {
          weight: 5,
          content: HourlyBars({ title: "Runs per hour", source: homeHours() }),
        },
        {
          weight: 3,
          content: SummaryList({
            title: "Pools",
            source: homePools(),
            link: { label: "Manage", path: "/pools" },
          }),
        },
      ],
    }),
    Columns({
      columns: [
        {
          weight: 5,
          content: SummaryList({
            title: "Running now",
            source: homeRunning(),
            link: { label: "View all", path: "/runs?state=running" },
          }),
        },
        {
          weight: 3,
          content: SummaryList({
            title: "Changes by people",
            source: homeChanges(),
            link: { label: "All activity", path: "/event-logs" },
          }),
        },
      ],
    }),
  ],
});
