import { defineFixtures, type Shape } from "../../ui-fixtures/src";
import { s3Art } from "../src/art";

const stretch = (text: string, shape: Shape) =>
  shape.longText ? `${text}_${"x".repeat(48)}` : text;

const emptyOr = <T>(shape: Shape, items: readonly T[]): T[] =>
  shape.rows ? [...items] : [];

const paged = (
  items: Record<string, unknown>[],
  extra: Record<string, unknown> = {},
) => ({
  items,
  total: items.length,
  ...extra,
});

export default defineFixtures({
  params: {
    bucket: "analytics-raw",
  },
  resources: {
    "s3-buckets-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            name: stretch("analytics-raw", shape),
            arn: `arn:aws:s3:::${stretch("analytics-raw", shape)}`,
            art: s3Art.buckets,
            region: "us-east-1",
            createdAt: "2025-03-14T10:15:00.000Z",
          },
          {
            name: "acme-lake",
            arn: "arn:aws:s3:::acme-lake",
            art: s3Art.buckets,
            region: "eu-central-1",
            createdAt: "2024-11-02T08:00:00.000Z",
          },
          {
            name: "ml-artifacts",
            arn: "arn:aws:s3:::ml-artifacts",
            art: s3Art.buckets,
            region: "us-west-2",
            createdAt: "2025-01-20T14:30:00.000Z",
          },
        ]),
        {
          choices: { region: ["eu-central-1", "us-east-1", "us-west-2"] },
          supports: ["region"],
        },
      ),
    "s3-activity-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            id: "act-1",
            bucket: "analytics-raw",
            key: stretch("orders/2026/11/part-0001.parquet", shape),
            path: "/buckets/analytics-raw?prefix=orders%2F2026%2F11%2F",
            operation: "Upload",
            tone: "healthy",
            objectUri: `s3://analytics-raw/${stretch("orders/2026/11/part-0001.parquet", shape)}`,
            at: "2026-02-01T11:54:00.000Z",
          },
          {
            id: "act-2",
            bucket: "acme-lake",
            key: "tmp/staging_dump.csv",
            path: "/buckets/acme-lake?prefix=tmp%2F",
            operation: "Delete",
            tone: "unavailable",
            objectUri: "s3://acme-lake/tmp/staging_dump.csv",
            at: "2026-02-01T11:40:00.000Z",
          },
          {
            id: "act-3",
            bucket: "acme-lake",
            key: "samples/customers.csv",
            path: "/buckets/acme-lake?prefix=samples%2F",
            operation: "Share link",
            tone: "warning",
            objectUri: "s3://acme-lake/samples/customers.csv",
            at: "2026-02-01T11:22:00.000Z",
          },
        ]),
        {
          choices: {
            operation: [
              "Upload",
              "Copy",
              "Move",
              "Delete",
              "Create folder",
              "Share link",
            ],
          },
          counts: {
            operation: {
              Upload: 1,
              Copy: 0,
              Move: 0,
              Delete: 1,
              "Create folder": 0,
              "Share link": 1,
            },
          },
          supports: ["operation"],
        },
      ),
    "s3-incomplete-uploads": (shape) =>
      emptyOr(shape, [
        {
          id: "upload-1",
          bucket: "analytics-raw",
          key: stretch("raw/events/dt=2026-11-27/part-00042.parquet", shape),
          started: "2026-02-01T09:12:00.000Z",
          parts: 14,
        },
        {
          id: "upload-2",
          bucket: "analytics-raw",
          key: "curated/orders_snapshot.tar.gz",
          started: "2026-01-31T21:45:00.000Z",
          parts: 6,
        },
      ]),
    "s3-bucket-settings": () => ({
      bucket: "analytics-raw",
      region: "us-east-1",
      policy: JSON.stringify(
        {
          Version: "2012-10-01",
          Statement: [
            {
              Sid: "DenyInsecureTransport",
              Effect: "Deny",
              Principal: "*",
              Action: "s3:*",
              Resource: [
                "arn:aws:s3:::analytics-raw",
                "arn:aws:s3:::analytics-raw/*",
              ],
              Condition: { Bool: { "aws:SecureTransport": "false" } },
            },
          ],
        },
        null,
        2,
      ),
      incompleteSummary:
        "2 unfinished. Their parts are stored and billed until aborted.",
      tiles: [
        {
          label: "Versioning",
          value: "Enabled",
          detail: "Deletes add a marker; older versions stay and are billed.",
          tone: "healthy",
        },
        {
          label: "Default encryption",
          value: "SSE-S3 (AES256)",
          detail: "Applies to objects uploaded from now on.",
          tone: "healthy",
        },
      ],
    }),
    "s3-buckets": (shape) =>
      emptyOr(shape, [
        {
          name: "analytics-raw",
          region: "us-east-1",
          createdAt: "2025-03-14T10:15:00.000Z",
        },
        {
          name: "acme-lake",
          region: "eu-central-1",
          createdAt: "2024-11-02T08:00:00.000Z",
        },
      ]),
    "s3-objects": (shape) => ({
      rows: emptyOr(shape, [
        {
          bucket: "analytics-raw",
          key: "orders/",
          name: "orders",
          type: "folder",
          size: null,
          lastModified: "",
          eTag: "",
          contentType: "",
          storageClass: "",
        },
        {
          bucket: "analytics-raw",
          key: "README.md",
          name: stretch("README.md", shape),
          type: "object",
          size: 2048,
          lastModified: "2026-02-01T10:00:00.000Z",
          eTag: '"d41d8cd98f00b204e9800998ecf8427e"',
          contentType: "text/markdown",
          storageClass: "STANDARD",
        },
      ]),
    }),
  },
});
