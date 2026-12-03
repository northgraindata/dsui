/** What the Host resources page reads, shared by the server and the browser. */
import { z } from "@northgraindata/dsui-plugin-sdk";

export const snapshotSchema = z.object({
  cores: z.number(),
  /** Over 1, 5 and 15 minutes. */
  load: z.array(z.number()),
  memoryUsed: z.number(),
  memoryTotal: z.number(),
  processMemory: z.number(),
  processUptime: z.string(),
  hostUptime: z.string(),
  volumes: z.array(
    z.object({
      mount: z.string(),
      path: z.string(),
      used: z.number(),
      total: z.number(),
    }),
  ),
  /** Empty for viewers who are not administrators. */
  processes: z.array(
    z.object({
      pid: z.number(),
      service: z.string(),
      adapter: z.string(),
      cpu: z.number().nullable(),
      memory: z.number().nullable(),
    }),
  ),
  activity: z.array(
    z.object({
      id: z.string(),
      at: z.number(),
      service: z.string(),
      adapter: z.string(),
      kind: z.string(),
      took: z.number(),
      outcome: z.enum(["active", "success", "error", "interrupted"]),
    }),
  ),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

export const seriesSchema = z.object({
  secs: z.number(),
  points: z.array(z.object({ time: z.number(), value: z.number() })),
});
