import {
  type AdapterNavigation,
  pageArtwork,
} from "@northgraindata/dsui-adapter-sdk";

export const navigation: AdapterNavigation = [
  {
    items: [
      { label: "Overview", path: "/", art: pageArtwork("home") },
      { label: "Queries", path: "/queries", art: pageArtwork("performance") },
      { label: "Catalog", path: "/catalog", art: pageArtwork("tables") },
      { label: "Pipelines", path: "/pipelines", art: pageArtwork("lineage") },
      { label: "SQL", path: "/sql", art: pageArtwork("query") },
    ],
  },
  {
    group: "Project",
    items: [
      { label: "Cost & usage", path: "/cost", art: pageArtwork("partitions") },
      { label: "Settings", path: "/settings", art: pageArtwork("deployment") },
    ],
  },
];
