import {
  type AdapterNavigation,
  pageArtwork,
} from "@northgraindata/dsui-adapter-sdk";

export const navigation: AdapterNavigation = [
  { items: [{ path: "/", label: "Overview", art: pageArtwork("home") }] },
  {
    group: "Monitor",
    items: [
      {
        path: "/runs",
        label: "Runs",
        art: pageArtwork("runs"),
        count: { resource: "failing-runs-count", alert: true },
      },
    ],
  },
  {
    group: "Catalog",
    items: [
      { path: "/lineage", label: "Lineage", art: pageArtwork("lineage") },
      { path: "/assets", label: "Assets", art: pageArtwork("assets") },
      { path: "/jobs", label: "Jobs", art: pageArtwork("jobs") },
    ],
  },
  {
    group: "Operate",
    items: [
      {
        path: "/automation",
        label: "Automation",
        art: pageArtwork("automation"),
        count: { resource: "failing-automation-count", alert: true },
      },
      {
        path: "/deployment",
        label: "Deployment",
        art: pageArtwork("deployment"),
        count: { resource: "broken-locations-count", alert: true },
      },
    ],
  },
];
