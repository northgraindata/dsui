import {
  Button,
  Collection,
  Columns,
  definePage,
  FailureCards,
  PageHeader,
  SummaryList,
} from "@northgraindata/dsui-adapter-sdk";
import { art } from "../art.js";
import {
  homeChanged,
  homeFailures,
  homeHeader,
  homeNext,
} from "../resources/lists.js";

export const overviewPage = definePage({
  path: "/",
  render: () => [
    Collection({
      source: homeHeader(),
      content: PageHeader({
        title: "Overview",
        art: art.home,
        facts: { field: "facts" },
        actions: Button({
          label: "New dashboard",
          link: "/dashboards/new",
          variant: "primary",
        }),
      }),
    }),
    FailureCards({ source: homeFailures() }),
    Columns({
      columns: [
        {
          content: SummaryList({
            title: "Up next",
            source: homeNext(),
            link: { label: "All tasks", path: "/tasks" },
          }),
        },
        {
          content: SummaryList({
            title: "Recently changed",
            source: homeChanged(),
            link: { label: "All dashboards", path: "/dashboards" },
          }),
        },
      ],
    }),
  ],
});
