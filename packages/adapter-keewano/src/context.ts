import { z } from "@northgraindata/dsui-adapter-sdk";
import type { KeewanoClient } from "./client.js";

export const keewanoConnectionSchema = z.object({
  token: z
    .string()
    .trim()
    .startsWith("kwpat-", "Use a personal access token, not a project API key")
    .describe("A personal access token from Settings → API Keys"),
  projectId: z.string().trim().uuid().describe("The ID of the project"),
});

export type KeewanoConfig = z.output<typeof keewanoConnectionSchema>;

export interface KeewanoContext {
  client: KeewanoClient;
}
