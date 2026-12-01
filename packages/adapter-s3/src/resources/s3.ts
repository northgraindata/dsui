import {
  type ActionRuntimeContext,
  defineResource,
  type Page,
  pageInput,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { activityStore } from "../activity.js";
import { s3Art } from "../art.js";
import type { S3Context } from "../context.js";

export const bucketInput = z.object({ bucket: z.string().min(1) });
export const objectInput = bucketInput.extend({ key: z.string().min(1) });

export const buckets = defineResource({
  id: "s3-buckets",
  query: (_, ctx: S3Context) => ctx.client.listBuckets(),
});
export const objects = defineResource({
  id: "s3-objects",
  input: bucketInput.extend({
    prefix: z.string().optional().default(""),
    token: z.string().optional(),
    search: z.boolean().optional(),
  }),
  query: (input, ctx: S3Context) => ctx.client.listObjects(input),
});
export const bucketInfo = defineResource({
  id: "s3-bucket-info",
  input: bucketInput,
  query: ({ bucket }, ctx: S3Context) => ctx.client.bucketInfo(bucket),
});
export const preview = defineResource({
  id: "s3-preview",
  input: objectInput,
  query: (input, ctx: S3Context) => ctx.client.preview(input),
});
export const versions = defineResource({
  id: "s3-versions",
  input: objectInput.extend({
    keyMarker: z.string().optional(),
    versionMarker: z.string().optional(),
  }),
  query: (input, ctx: S3Context) => ctx.client.versions(input),
});
export const objectDetails = defineResource({
  id: "s3-object-details",
  input: objectInput,
  query: (input, ctx: S3Context) => ctx.client.getObjectDetails(input),
});

const bytes = (n: number) => {
  const i = n > 0 ? Math.min(4, Math.floor(Math.log2(n) / 10)) : 0;
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${["B", "KiB", "MiB", "GiB", "TiB"][i]}`;
};

const bucketsPageInput = pageInput.extend({
  region: z.string().default(""),
});

export const bucketListPage = defineResource({
  id: "s3-buckets-page",
  input: bucketsPageInput,
  query: async (
    { limit, offset, search, region },
    ctx: S3Context,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.listBuckets();
    const needle = search.trim().toLowerCase();
    const filtered = all
      .filter((b) => {
        if (region && b.region !== region) return false;
        if (needle && !b.name.toLowerCase().includes(needle)) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      items: filtered.slice(offset, offset + limit).map((b) => ({
        name: b.name,
        arn: `arn:aws:s3:::${b.name}`,
        art: s3Art.buckets,
        region: b.region || "—",
        createdAt: b.createdAt || null,
      })),
      total: filtered.length,
      choices: {
        region: [...new Set(all.map((b) => b.region).filter(Boolean))].sort(),
      },
      supports: ["region"],
    };
  },
});

const OP_TONES: Record<string, string> = {
  Deleted: "unavailable",
  Delete: "unavailable",
  Uploaded: "healthy",
  Upload: "healthy",
  "Presigned URL": "warning",
  "Share link": "warning",
};

const activityPageInput = pageInput.extend({
  operation: z.string().default(""),
});

export const activityListPage = defineResource({
  id: "s3-activity-page",
  input: activityPageInput,
  query: async (
    { limit, offset, search, operation },
    ctx: S3Context & ActionRuntimeContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const entries = ctx.stores.get(activityStore).get().entries;
    const needle = search.trim().toLowerCase();
    const matching = entries.filter((item) => {
      if (!needle) return true;
      return `${item.bucket} ${item.key} ${item.operation}`
        .toLowerCase()
        .includes(needle);
    });
    const filtered = matching.filter(
      (item) => !operation || item.operation === operation,
    );
    const STANDARD_OPS = [
      "Upload",
      "Copy",
      "Move",
      "Delete",
      "Create folder",
      "Share link",
    ];
    const ops = [
      ...STANDARD_OPS,
      ...[...new Set(matching.map((item) => item.operation))].filter(
        (op) => !STANDARD_OPS.includes(op),
      ),
    ];
    return {
      items: filtered.slice(offset, offset + limit).map((item) => {
        const prefix = item.key.replace(/[^/]+\/?$/, "");
        const path = `/buckets/${encodeURIComponent(item.bucket)}${prefix ? `?prefix=${encodeURIComponent(prefix)}` : ""}`;
        return {
          id: item.id,
          bucket: item.bucket,
          key: item.key,
          path,
          operation: item.operation,
          tone: OP_TONES[item.operation] ?? "info",
          objectUri: `s3://${item.bucket}/${item.key}`,
          at: item.at,
        };
      }),
      total: filtered.length,
      choices: { operation: ops },
      counts: {
        operation: Object.fromEntries(
          ops.map((op) => [
            op,
            matching.filter((item) => item.operation === op).length,
          ]),
        ),
      },
      supports: ["operation"],
    };
  },
});

export const bucketSettings = defineResource({
  id: "s3-bucket-settings",
  input: bucketInput,
  query: async ({ bucket }, ctx: S3Context) => {
    const [info, allBuckets] = await Promise.all([
      ctx.client.bucketInfo(bucket),
      ctx.client.listBuckets(),
    ]);
    const meta = allBuckets.find((b) => b.name === bucket);
    const uploads = (info.uploads ?? []).map((u) => ({
      id: u.id,
      bucket,
      key: u.key,
      started: u.started,
      parts: u.parts ?? "—",
    }));
    return {
      bucket,
      region: meta?.region || "—",
      policy: info.policy || "// No bucket policy configured.",
      incompleteSummary: `${info.multipartPartial ? "≥ " : ""}${info.multipartUploads.toLocaleString("en-US")} unfinished. Their parts are stored and billed until aborted.`,
      uploads,
      tiles: [
        {
          label: "Versioning",
          value: info.versioning || "Disabled",
          detail:
            info.versioning === "Enabled"
              ? "Deletes add a marker; older versions stay and are billed."
              : "Overwrites and deletes replace objects directly.",
          tone: info.versioning === "Enabled" ? "healthy" : "neutral",
        },
        {
          label: "Default encryption",
          value: info.encryption || "None",
          detail: "Applies to objects uploaded from now on.",
          tone:
            info.encryption && info.encryption !== "None"
              ? "healthy"
              : "neutral",
        },
      ],
    };
  },
});

export const bucketUploads = defineResource({
  id: "s3-incomplete-uploads",
  input: bucketInput,
  query: async ({ bucket }, ctx: S3Context) => {
    const info = await ctx.client.bucketInfo(bucket);
    return (info.uploads ?? []).map((u) => ({
      id: u.id,
      bucket,
      key: u.key,
      started: u.started,
      parts: u.parts ?? "—",
    }));
  },
});
