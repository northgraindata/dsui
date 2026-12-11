import {
  Chart,
  Collection,
  definePage,
  KeyValue,
  PageHeader,
  pageArtwork,
  Section,
  StatTiles,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import {
  costByDay,
  costByUser,
  costTiles,
  settings,
  storageByDataset,
} from "../resources/project.js";

export const costPage = definePage({
  path: "/cost",
  render: () => [
    PageHeader({ title: "Cost & usage", art: pageArtwork("partitions") }),
    Collection({
      source: costTiles({}),
      content: StatTiles({ field: "tiles" }),
    }),
    Section({
      title: "Query cost per day, USD at list price",
      content: Chart({
        source: costByDay({}),
        kind: "area",
        label: "USD",
        windows: [{ label: "30d", secs: 30 * 86_400 }],
      }),
    }),
    Table({
      source: costByUser({}),
      variant: "records",
      noun: "user",
      title: "Usage by user, 30 days",
      columns: [
        {
          id: "user",
          label: "User",
          strong: true,
          width: "minmax(240px, 1fr)",
        },
        { id: "runs", label: "Runs", width: "100px" },
        { id: "billed", label: "Billed", width: "120px" },
        { id: "cost", label: "Cost", width: "110px" },
      ],
    }),
    Table({
      source: storageByDataset({}),
      variant: "records",
      noun: "dataset",
      title: "Storage by dataset",
      columns: [
        {
          id: "dataset",
          label: "Dataset",
          strong: true,
          width: "minmax(240px, 1fr)",
        },
        { id: "logical", label: "Logical", width: "120px" },
        { id: "physical", label: "Physical", width: "120px" },
        { id: "cost", label: "Per month", width: "110px" },
      ],
    }),
  ],
});

export const settingsPage = definePage({
  path: "/settings",
  render: () => [
    PageHeader({ title: "Settings", art: pageArtwork("deployment") }),
    KeyValue({ title: "Connection", source: settings({}) }),
  ],
});
