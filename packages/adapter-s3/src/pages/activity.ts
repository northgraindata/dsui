import {
  Callout,
  definePage,
  PageHeader,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { s3Art } from "../art.js";
import { activityListPage } from "../resources/s3.js";

export const activityPage = definePage({
  path: "/activity",
  render: () => [
    PageHeader({
      title: "Changes made in DSUI",
      art: s3Art.activity,
    }),
    Callout({
      title:
        "This is what DSUI did. Changes made by other tools are not here; use CloudTrail for a full audit.",
      tone: "warning",
    }),
    Table({
      source: activityListPage({}),
      variant: "records",
      noun: "change",
      rowStatus: { label: "operation", tone: "tone" },
      columns: [
        { id: "at", label: "When", format: "datetime", width: "140px" },
        { id: "operation", label: "Operation", width: "130px" },
        {
          id: "objectUri",
          label: "Object",
          mono: true,
          strong: true,
          width: "minmax(240px, 1fr)",
        },
      ],
      paged: {
        search: "Search by key",
        filters: [
          {
            param: "operation",
            label: "All",
            style: "segments",
            options: [],
          },
        ],
        pageSize: 25,
      },
      rowLink: {
        path: "/buckets/:bucket",
        params: { bucket: "bucket" },
        field: "path",
      },
    }),
  ],
});
