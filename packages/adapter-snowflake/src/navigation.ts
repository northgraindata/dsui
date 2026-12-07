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
      { label: "Ingestion", path: "/ingestion", art: pageArtwork("artifacts") },
      {
        label: "Transformation",
        path: "/transformation",
        art: pageArtwork("lineage"),
      },
      { label: "SQL", path: "/sql", art: pageArtwork("query") },
    ],
  },
  {
    group: "Account",
    items: [
      { label: "Compute", path: "/compute", art: pageArtwork("automation") },
      { label: "Cost & usage", path: "/cost", art: pageArtwork("partitions") },
      { label: "Governance", path: "/governance", art: pageArtwork("users") },
      { label: "Settings", path: "/settings", art: pageArtwork("deployment") },
    ],
  },
];
