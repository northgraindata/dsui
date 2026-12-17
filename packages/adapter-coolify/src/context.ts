import { z } from "@northgraindata/dsui-adapter-sdk";
import { CoolifyClient, type CoolifyConfig } from "./client.js";

export const coolifyConnectionSchema = z.object({
  baseUrl: z
    .string()
    .trim()
    .url()
    .refine((value) => /^https?:$/.test(new URL(value).protocol), {
      message: "Use an http or https address",
    })
    .describe(
      "Address of your Coolify, for example https://coolify.example.com",
    ),
  apiToken: z.string().min(1).describe("A token from Keys & Tokens in Coolify"),
});

export type CoolifyContextConfig = z.output<typeof coolifyConnectionSchema>;

export interface CoolifyContext {
  client: CoolifyClient;
}

export function createCoolifyContext(config: CoolifyConfig): CoolifyContext {
  return { client: new CoolifyClient(config) };
}
