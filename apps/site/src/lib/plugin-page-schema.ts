import { z } from "astro/zod";

import { featureIconSchema } from "./feature-icons";

const text = z.string().min(1);
const tone = z.enum(["ok", "warn", "bad", "info", "muted"]).default("muted");
const pair = z.object({ label: text, value: text });

/**
 * An illustration of the plugin with made-up data, drawn by the page. It must
 * only show what the plugin really shows or sends.
 */
export const previewSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("rows"),
    title: text,
    rows: z
      .array(
        z.object({ label: text, detail: text.optional(), value: text, tone }),
      )
      .min(2),
    note: z.object({ tag: text, title: text, text }).optional(),
  }),
  z.object({
    kind: z.literal("strips"),
    title: text,
    rows: z
      .array(
        z.object({
          label: text,
          value: text,
          /** Positions in the strip that were not healthy. */
          down: z.array(z.number().int().min(0).max(35)).default([]),
        }),
      )
      .min(2),
  }),
  z.object({
    kind: z.literal("meters"),
    title: text,
    rows: z.array(pair.extend({ percent: z.number().min(0).max(100) })).min(2),
  }),
  z.object({
    kind: z.literal("events"),
    title: text,
    badge: text.optional(),
    events: z
      .array(z.object({ time: text, title: text, detail: text, tone }))
      .min(3),
  }),
  z.object({
    kind: z.literal("message"),
    channel: text,
    title: text,
    fields: z.array(pair).min(2),
    action: text,
  }),
  z.object({
    kind: z.literal("report"),
    title: text,
    meta: text,
    sections: z.array(pair).min(2),
    result: z.object({ title: text, text }),
  }),
  z.object({
    kind: z.literal("chat"),
    title: text,
    messages: z
      .array(z.object({ from: z.enum(["you", "assistant"]), text }))
      .min(2),
  }),
]);

export type Preview = z.infer<typeof previewSchema>;

export const pluginPageSchema = z.object({
  seoTitle: text.max(60),
  description: text.max(160),
  heading: text,
  intro: text,
  preview: previewSchema,
  /** What goes into the plugin and what comes out of it. */
  flow: z.object({
    inputs: z.array(text).min(2).max(4),
    action: text,
    outputs: z.array(text).min(2).max(4),
  }),
  capabilities: z
    .array(z.object({ icon: featureIconSchema, title: text, text }))
    .length(4),
  /** Limits and behaviour a buyer would otherwise learn too late. */
  notes: z
    .array(z.object({ icon: featureIconSchema, title: text, text }))
    .min(2)
    .max(4),
  /** Only for open-source plugins; paid ones are not set up from here. */
  setup: z.object({ intro: text, config: text }).optional(),
  worksWith: z
    .array(z.object({ slug: text, text }))
    .min(2)
    .max(3),
  faq: z.array(z.object({ question: text, answer: text })).min(3),
});
