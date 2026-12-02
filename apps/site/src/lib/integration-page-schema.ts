import { z } from "astro/zod";

import { featureIconSchema } from "./feature-icons";

const text = z.string().min(1);

/**
 * The long-form content of one integration's own page. Each is written for what
 * people search about that tool, and claims only what the adapter documents.
 */
export const integrationPageSchema = z.object({
  /** Search results cut titles and descriptions beyond these lengths. */
  seoTitle: text.max(60),
  description: text.max(160),
  heading: text,
  intro: text,
  preview: z.boolean().default(false),
  /** In gallery order: `<slug>.webp`, `<slug>-2.webp`, `<slug>-3.webp`. */
  shots: z.array(z.object({ label: text, alt: text })).length(3),
  capabilities: z
    .array(z.object({ icon: featureIconSchema, title: text, text }))
    .min(4)
    .max(6),
  connect: z.object({
    intro: text,
    methods: z.array(z.object({ name: text, text })).min(2),
    config: text,
  }),
  /** An honest split between DSUI and what people use today. */
  fit: z.object({
    tool: text,
    dsui: z.array(text).min(2),
    native: z.array(text).min(2),
  }),
  together: z.array(z.object({ slug: text, text })).length(3),
  faq: z.array(z.object({ question: text, answer: text })).min(4),
});

export const shotPath = (slug: string, index: number): string =>
  `/assets/integrations/${slug}${index === 0 ? "" : `-${index + 1}`}.webp`;
