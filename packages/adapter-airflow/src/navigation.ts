import type { AdapterNavigation } from "@northgraindata/dsui-adapter-sdk";
import { art } from "./art.js";

export const navigation: AdapterNavigation = [
  { items: [{ path: "/", label: "Home", art: art.home }] },
  {
    group: "Monitor",
    items: [
      {
        path: "/dags",
        label: "DAGs",
        art: art.dags,
        count: { resource: "failing-dag-count", alert: true },
      },
      { path: "/runs", label: "Runs", art: art.runs },
      { path: "/assets", label: "Assets", art: art.assets },
    ],
  },
  {
    group: "Configure",
    items: [
      { path: "/connections", label: "Connections", art: art.connections },
      { path: "/variables", label: "Variables", art: art.variables },
      {
        path: "/pools",
        label: "Pools",
        art: art.pools,
        count: { resource: "full-pool-count" },
      },
      { path: "/event-logs", label: "Activity", art: art.activity },
    ],
  },
];
