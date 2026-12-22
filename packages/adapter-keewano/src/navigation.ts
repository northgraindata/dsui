import {
  type AdapterNavigation,
  pageArtwork,
} from "@northgraindata/dsui-adapter-sdk";

export const navigation: AdapterNavigation = [
  {
    items: [
      { label: "Overview", path: "/", art: pageArtwork("home") },
      { label: "Catalog", path: "/catalog", art: pageArtwork("tables") },
    ],
  },
  {
    group: "Query",
    items: [
      { label: "SQL", path: "/sql", art: pageArtwork("query") },
      { label: "Lua", path: "/lua", art: pageArtwork("automation") },
    ],
  },
  {
    group: "Reports",
    items: [
      {
        label: "Saved reports",
        path: "/reports",
        art: pageArtwork("dashboards"),
      },
      {
        label: "Analytics",
        path: "/analytics",
        art: pageArtwork("performance"),
      },
    ],
  },
];
