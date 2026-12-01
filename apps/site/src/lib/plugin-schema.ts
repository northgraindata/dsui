import { z } from "astro/zod";

export const pluginGroups = {
  monitor: "Monitor",
  respond: "Respond",
  ai: "AI",
  platform: "Team and platform",
} as const;

export type PluginGroup = keyof typeof pluginGroups;

/** One listed plugin. Paid plugins live outside this repository. */
export const pluginSchema = z.object({
  name: z.string().min(1),
  group: z.enum(Object.keys(pluginGroups) as [PluginGroup, ...PluginGroup[]]),
  plan: z.enum(["open-source", "cloud"]),
  /** Position on the product page. */
  order: z.number().int().positive(),
  tagline: z.string().min(1),
  features: z.array(z.string().min(1)).length(3),
  icon: z.string().startsWith("/assets/"),
  /**
   * Where the card leads: a path below the docs base URL, the source for a
   * plugin without a guide, or the plans for a paid one.
   */
  link: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("docs"), href: z.string().startsWith("/") }),
    z.object({ kind: z.literal("source"), href: z.url() }),
    z.object({ kind: z.literal("pricing") }),
  ]),
});
