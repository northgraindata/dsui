import {
  CodeBlock,
  definePage,
  PageHeader,
  Resource,
  StatTiles,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { abortMultipartUpload } from "../actions/objects.js";
import { s3Art } from "../art.js";
import { bucketSettings, bucketUploads } from "../resources/s3.js";

export const bucketSettingsPage = definePage({
  path: "/buckets/:bucket/settings",
  render: ({ params }) => [
    Resource({
      source: bucketSettings({ bucket: params.bucket }),
      content: [
        PageHeader({
          title: params.bucket,
          art: s3Art.settings,
          crumbs: [{ label: "Buckets", link: "/" }],
          meta: { field: "region" },
        }),
        StatTiles({ field: "tiles" }),
        Table({
          title: "Incomplete uploads",
          source: bucketUploads({ bucket: params.bucket }),
          variant: "records",
          noun: "upload",
          columns: [
            {
              id: "key",
              label: "Key",
              mono: true,
              strong: true,
              width: "minmax(220px, 2fr)",
            },
            {
              id: "started",
              label: "Started",
              format: "datetime",
              width: "150px",
            },
            {
              id: "parts",
              label: "Parts",
              width: "90px",
            },
          ],
          rowActions: [
            {
              label: "Abort",
              icon: "trash",
              variant: "danger",
              action: abortMultipartUpload,
              input: {
                bucket: "bucket",
                key: "key",
                uploadId: "id",
              },
              confirmation: {
                title: "Abort this upload?",
                description:
                  "S3 deletes the parts uploaded so far. The upload cannot be resumed.",
                confirmLabel: "Abort upload",
              },
            },
          ],
        }),
        CodeBlock({
          label: "Bucket policy",
          value: { field: "policy" },
          language: "text",
        }),
      ],
    }),
  ],
});
