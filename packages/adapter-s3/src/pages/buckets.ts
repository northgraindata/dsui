import {
  definePage,
  PageHeader,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { s3Art } from "../art.js";
import { bucketListPage } from "../resources/s3.js";

export const fileBrowserPage = definePage({
  path: "/",
  render: () => [
    PageHeader({ title: "Buckets", art: s3Art.buckets }),
    Table({
      source: bucketListPage({}),
      variant: "records",
      noun: "bucket",
      columns: [
        {
          id: "name",
          label: "Bucket",
          image: { field: "art", fallback: "bucket" },
          strong: true,
          width: "minmax(220px, 2fr)",
        },
        {
          id: "region",
          label: "Region",
          mono: true,
          width: "160px",
        },
        {
          id: "createdAt",
          label: "Created",
          format: "datetime",
          width: "150px",
        },
      ],
      paged: {
        search: "Find a bucket",
        filters: [
          {
            param: "region",
            label: "All regions",
            options: [],
          },
        ],
        pageSize: 25,
      },
      rowLink: {
        path: "/buckets/:bucket",
        params: { bucket: "name" },
      },
      rowActions: [
        {
          label: "Copy ARN",
          icon: "copy",
          copy: { field: "arn", label: "ARN" },
        },
        {
          label: "Settings",
          icon: "gear",
          link: {
            path: "/buckets/:bucket/settings",
            params: { bucket: "name" },
          },
        },
      ],
    }),
  ],
});
