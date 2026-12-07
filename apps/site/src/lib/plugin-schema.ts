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
  /** Shown in the plugin map at the top of the product page. Kept to a chosen few so it never runs out of room. */
  featured: z.boolean().default(false),
  /** Set when another company makes the plugin and we list it with them. */
  partner: z.object({ name: z.string().min(1), url: z.url() }).optional(),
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
