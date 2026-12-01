import type { AdapterNavigation } from "@northgraindata/dsui-adapter-sdk";
import { art } from "./art.js";

export const navigation: AdapterNavigation = [
  {
    items: [
      { path: "/", label: "Overview", art: art.home },
      {
        path: "/catalog",
        label: "Catalog",
        art: art.catalog,
        count: { resource: "failing-model-count", alert: true },
      },
      {
        path: "/tests",
        label: "Tests",
        art: art.tests,
        count: { resource: "failing-test-count", alert: true },
      },
      { path: "/runs", label: "Runs", art: art.runs },
      { path: "/jobs", label: "Jobs", art: art.jobs, shownWhen: "has-jobs" },
    ],
  },
  {
    group: "Project",
    items: [
      { path: "/docs", label: "Docs", art: art.docs },
      { path: "/artifacts", label: "Artifacts", art: art.artifacts },
    ],
  },
];
