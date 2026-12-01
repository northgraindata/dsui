import { z } from "astro/zod";

export const categories = {
  orchestration: "Orchestration",
  transformation: "Transformation",
  databases: "Databases",
  storage: "Storage",
  analytics: "Analytics",
} as const;

export type Category = keyof typeof categories;

const entry = z.object({
  name: z.string().min(1),
  category: z.enum(Object.keys(categories) as [Category, ...Category[]]),
  /** Position in the stack picker and the directory. */
  order: z.number().int().positive(),
  tagline: z.string().min(1),
  /** Offered in the stack picker, which stays small as the directory grows. */
  picker: z.boolean().default(false),
  features: z.array(z.string().min(1)).length(3),
  logo: z.string().startsWith("/assets/logos/"),
  /** Path below the docs base URL. */
  docs: z.string().startsWith("/"),
  source: z.url(),
});

/**
 * One listed integration. An adapter may live in another repository, so the
 * site keeps its own entry instead of importing adapter packages.
 */
export const integrationSchema = z.discriminatedUnion("tier", [
  entry.extend({ tier: z.literal("official") }),
  entry.extend({ tier: z.literal("community") }),
  entry.extend({
    tier: z.literal("partner"),
    partner: z.object({ name: z.string().min(1), url: z.url() }),
  }),
]);
