import type { AdapterNavigation } from "@northgraindata/dsui-adapter-sdk";
import { art } from "./art.js";

export const navigation: AdapterNavigation = [
  {
    items: [
      { path: "/", label: "Overview", art: art.home },
      { path: "/dashboards", label: "Dashboards", art: art.dashboards },
      {
        path: "/tasks",
        label: "Tasks",
        art: art.jobs,
        count: { resource: "failing-task-count", alert: true },
      },
      { path: "/query", label: "SQL", art: art.query },
    ],
  },
];
