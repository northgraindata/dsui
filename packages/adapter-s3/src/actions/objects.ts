import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { activityStore } from "../activity.js";
import type { S3Context } from "../context.js";
import {
  bucketInfo,
  bucketSettings,
  bucketUploads,
  objectDetails,
  objects,
} from "../resources/s3.js";
import { objectsDeleted, objectUploaded } from "../signals.js";

type Ctx = S3Context & ActionRuntimeContext;
const objectInput = z.object({
  bucket: z.string().min(1),
  key: z.string().min(1),
});

export const deleteObjects = defineAction({
  id: "s3-delete-objects",
  input: z.object({
    bucket: z.string().min(1),
    keys: z.array(z.string().min(1)).min(1).max(1000),
    prefix: z.string().optional(),
  }),
  run: async ({ bucket, keys, prefix }, ctx: Ctx) => {
    await ctx.client.deleteObjects({ bucket, keys }, ctx.signal);
    ctx.emit(objectsDeleted, { bucket, keys, deletedCount: keys.length });
    record(ctx, "Delete", bucket, keys.join(", "));
    ctx.invalidate(objects, { bucket, prefix: prefix ?? "" });
    ctx.invalidate(objectDetails);
    return { deleted: keys.length };
  },
});

function record(ctx: Ctx, operation: string, bucket: string, key: string) {
  const store = ctx.stores.get(activityStore);
  store.set({
    entries: [
      {
        id: crypto.randomUUID(),
        operation,
        bucket,
        key,
        at: new Date().toISOString(),
      },
      ...store.get().entries,
    ].slice(0, 200),
  });
}
export const readActivity = defineAction({
  id: "s3-read-activity",
  safe: true,
  run: (_, ctx: Ctx) => ctx.stores.get(activityStore).get().entries,
});
export const uploadObject = defineAction({
  id: "s3-upload",
  input: objectInput.extend({
    base64: z.string().max(7_000_000),
    contentType: z.string().default("application/octet-stream"),
  }),
  run: async (input, ctx: Ctx) => {
    await ctx.client.upload(input);
    ctx.emit(objectUploaded, {
      bucket: input.bucket,
      key: input.key,
      contentType: input.contentType,
      sizeBytes: base64Size(input.base64),
    });
    record(ctx, "Upload", input.bucket, input.key);
    ctx.invalidate(objects);
    return { key: input.key };
  },
});

function base64Size(value: string): number {
  if (!value) return 0;
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((value.length * 3) / 4) - padding);
}
export const createFolder = defineAction({
  id: "s3-create-folder",
  input: objectInput,
  run: async (input, ctx: Ctx) => {
    const key = input.key.endsWith("/") ? input.key : `${input.key}/`;
    await ctx.client.upload({
      ...input,
      key,
      base64: "",
      contentType: "application/x-directory",
    });
    record(ctx, "Create folder", input.bucket, key);
    ctx.invalidate(objects);
    return { key };
  },
});
export const copyObject = defineAction({
  id: "s3-copy",
  input: objectInput.extend({
    destinationBucket: z.string().min(1),
    destinationKey: z.string().min(1),
    move: z.boolean().default(false),
  }),
  run: async (input, ctx: Ctx) => {
    await ctx.client.copy(input);
    record(
      ctx,
      input.move ? "Move" : "Copy",
      input.destinationBucket,
      input.destinationKey,
    );
    ctx.invalidate(objects);
    return { key: input.destinationKey };
  },
});

export const presignGet = defineAction({
  id: "s3-presign-get",
  input: objectInput.extend({
    expiresIn: z.coerce.number().int().min(60).max(604800).optional(),
  }),
  run: async (input, ctx: Ctx) => {
    const link = await ctx.client.presignGet(input, ctx.signal);
    record(ctx, "Share link", input.bucket, input.key);
    return link;
  },
});

export const downloadFolderZip = defineAction({
  id: "s3-download-folder-zip",
  input: z.object({
    bucket: z.string().min(1),
    prefix: z.string().min(1),
  }),
  run: (input, ctx: Ctx) => ctx.client.downloadFolderZip(input, ctx.signal),
});

export const abortMultipartUpload = defineAction({
  id: "s3-abort-upload",
  input: objectInput.extend({ uploadId: z.string().min(1) }),
  run: async (input, ctx: Ctx) => {
    if (!ctx.client.abortMultipartUpload)
      throw new Error("Multipart abort is not supported by this S3 client");
    await ctx.client.abortMultipartUpload(input, ctx.signal);
    record(ctx, "Delete", input.bucket, input.key);
    ctx.invalidate(bucketInfo, { bucket: input.bucket });
    ctx.invalidate(bucketSettings, { bucket: input.bucket });
    ctx.invalidate(bucketUploads, { bucket: input.bucket });
    return { aborted: input.uploadId };
  },
});
