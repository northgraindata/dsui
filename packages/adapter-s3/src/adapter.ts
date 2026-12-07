import { defineAdapter } from "@northgraindata/dsui-adapter-sdk";
import {
  abortMultipartUpload,
  copyObject,
  createFolder,
  deleteObjects,
  downloadFolderZip,
  presignGet,
  readActivity,
  uploadObject,
} from "./actions/objects.js";
import { activityStore } from "./activity.js";
import { s3Art } from "./art.js";
import { createS3Client } from "./client.js";
import {
  createContext,
  type S3Client,
  type S3Config,
  s3ConnectionSchema,
} from "./context.js";
import { s3Health } from "./health.js";
import { s3IconUrl } from "./logo.js";
import { activityPage } from "./pages/activity.js";
import { browserPage } from "./pages/browser.js";
import { fileBrowserPage } from "./pages/buckets.js";
import { bucketSettingsPage } from "./pages/settings.js";
import { presentation } from "./presentation";
import {
  activityListPage,
  bucketInfo,
  bucketListPage,
  bucketSettings,
  buckets,
  bucketUploads,
  objectDetails,
  objects,
  preview,
  versions,
} from "./resources/s3.js";
import { s3Signals } from "./signals.js";

export function createS3Adapter(
  createClient: (config: S3Config) => S3Client = createS3Client,
) {
  return defineAdapter({
    metadata: {
      id: "s3",
      name: "S3",
      version: "0.1.0",
      author: "DSUI",
      iconUrl: s3IconUrl,
      presentation,
      description: "Browse and manage S3-compatible object storage.",
      navigation: [
        {
          group: "All buckets",
          items: [
            { path: "/", label: "Buckets", art: s3Art.buckets },
            {
              path: "/activity",
              label: "Activity",
              art: s3Art.activity,
            },
          ],
        },
        {
          group: "Open bucket",
          switcher: { resource: "s3-buckets", pathPrefix: "/buckets/" },
          items: [
            {
              path: "/buckets/:bucket",
              label: "Files",
              art: s3Art.files,
            },
            {
              path: "/buckets/:bucket/settings",
              label: "Settings",
              art: s3Art.settings,
            },
          ],
        },
      ],
    },
    connectionMethods: {
      s3: {
        label: "S3-compatible storage",
        description: "AWS S3, MinIO, or a compatible endpoint.",
        schema: s3ConnectionSchema,
        contextIdleTimeoutMs: 300_000,
      },
    },
    context: async (config: S3Config) => {
      const client = createClient(config);
      try {
        await client.listBuckets();
        return createContext(client, config);
      } catch (error) {
        client.dispose();
        throw error;
      }
    },
    disposeContext: (ctx) => ctx.client.dispose(),
    // Object storage can be remote; a second is unremarkable for a listing.
    latencyBudgetMs: 2_000,
    health: s3Health,
    signals: s3Signals,
    stores: [activityStore],
    resources: [
      buckets,
      bucketListPage,
      activityListPage,
      bucketSettings,
      bucketUploads,
      objects,
      objectDetails,
      bucketInfo,
      preview,
      versions,
    ],
    actions: [
      deleteObjects,
      presignGet,
      uploadObject,
      createFolder,
      copyObject,
      readActivity,
      downloadFolderZip,
      abortMultipartUpload,
    ],
    pages: [fileBrowserPage, activityPage, browserPage, bucketSettingsPage],
  });
}

export const s3Adapter = createS3Adapter();

export default s3Adapter;
