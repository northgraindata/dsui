import { z } from "@northgraindata/dsui-adapter-sdk";
import type { BigQueryClient } from "./client.js";

const commonFields = {
  projectId: z.string().regex(/^[a-z][a-z0-9.:-]{4,62}$/),
  location: z
    .string()
    .regex(/^[A-Za-z0-9-]+$/)
    .default("US"),
  maximumBytesBilled: z
    .number()
    .int()
    .positive()
    .default(1024 ** 4),
  readOnly: z.boolean().default(false),
};

export const keyConnectionSchema = z.object({
  ...commonFields,
  method: z.literal("service-account"),
  keyFile: z.string().min(1),
});

export const adcConnectionSchema = z.object({
  ...commonFields,
  method: z.literal("adc"),
});

export type BigQueryConfig =
  | z.output<typeof keyConnectionSchema>
  | z.output<typeof adcConnectionSchema>;

export interface BigQueryContext {
  client: BigQueryClient;
  config: BigQueryConfig;
  /** Reads of `INFORMATION_SCHEMA`, which BigQuery bills, are kept a while. */
  cache: Map<string, { at: number; value: Promise<unknown> }>;
}
