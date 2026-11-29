import {
  Collection,
  definePage,
  Lineage,
  PageHeader,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { art } from "../art.js";
import {
  assetEventList,
  assetHeader,
  assetLineage,
  assetList,
} from "../resources/assets.js";

export const assetListPage = definePage({
  path: "/assets",
  render: () => [
    PageHeader({ title: "Assets", art: art.assets }),
    Table({
      source: assetList({}),
      variant: "records",
      noun: "asset",
      paged: {
        search: "Search by name or URI",
        filters: [{ param: "group", label: "All groups", options: [] }],
      },
      columns: [
        {
          id: "name",
          label: "Asset",
          image: { field: "", fallback: "database", fallbackField: "glyph" },
          detail: { field: "uri" },
          width: "minmax(250px, 1.4fr)",
        },
        { id: "group", label: "Group", width: "90px" },
        {
          id: "writtenBy",
          label: "Written by",
          width: "minmax(140px, 1fr)",
        },
        { id: "schedules", label: "Schedules", width: "90px" },
        {
          id: "lastEventAt",
          label: "Last event",
          format: "datetime",
          empty: "lastEventNote",
          width: "130px",
        },
      ],
      rowLink: { path: "/assets/:assetId", params: { assetId: "assetId" } },
    }),
  ],
});

export const assetDetailPage = definePage({
  path: "/assets/:assetId",
  render: ({ params }) => {
    const input = { assetId: Number(params.assetId) };
    return [
      Collection({
        source: assetHeader(input),
        content: PageHeader({
          art: art.assets,
          crumbs: [{ label: "Assets", link: "/assets" }],
          title: { field: "name" },
          description: { field: "uri" },
          facts: { field: "facts" },
        }),
      }),
      Lineage({ title: "Lineage", source: assetLineage(input), art: art.dags }),
      Table({
        source: assetEventList(input),
        variant: "records",
        noun: "event",
        title: "Events",
        paged: {},
        columns: [
          {
            id: "timestamp",
            label: "Time",
            format: "datetime",
            width: "150px",
          },
          {
            id: "sourceDagId",
            label: "Source DAG",
            strong: true,
            width: "minmax(180px, 1fr)",
          },
          { id: "sourceTaskId", label: "Source task", width: "150px" },
          { id: "triggeredRuns", label: "Runs triggered", width: "120px" },
        ],
        rowLink: {
          path: "/dags/:dagId",
          params: { dagId: "sourceDagId" },
        },
      }),
    ];
  },
});
