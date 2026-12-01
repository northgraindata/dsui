import { z } from "zod";

/** Optional, author-maintained catalog content. Runtime capabilities remain separate. */
export const adapterPresentationSchema = z.object({
  category: z.string().trim().min(1).optional(),
  overview: z.string().trim().min(1).optional(),
  features: z
    .array(
      z.object({
        title: z.string().trim().min(1),
        description: z.string().trim().min(1).optional(),
      }),
    )
    .optional(),
  compatibility: z.array(z.string().trim().min(1)).optional(),
  limitations: z.array(z.string().trim().min(1)).optional(),
  links: z
    .array(
      z.object({
        kind: z.enum(["website", "documentation", "source"]).optional(),
        label: z.string().trim().min(1),
        href: z
          .string()
          .url()
          .refine(
            (value) => /^https?:\/\//i.test(value),
            "Catalog links must use HTTP or HTTPS",
          ),
      }),
    )
    .optional(),
});

export type AdapterPresentation = z.infer<typeof adapterPresentationSchema>;

/** Artwork travels with the adapter, as its logo does. */
const art = z.string().startsWith("data:image/");

/** The adapter's sidebar: its pages under short headings, each with art. */
export const adapterNavigationSchema = z.array(
  z.object({
    group: z.string().trim().min(1).optional(),
    switcher: z
      .object({
        resource: z.string().min(1),
        pathPrefix: z.string().startsWith("/"),
      })
      .optional(),
    items: z
      .array(
        z.object({
          path: z.string().startsWith("/"),
          label: z.string().trim().min(1),
          art: art.optional(),
          /**
           * A resource without input that returns whether this connection has
           * the page, such as one only a hosted service offers. The page is
           * listed once it answers true.
           */
          shownWhen: z.string().min(1).optional(),
          /**
           * A resource without input that returns a number, shown beside the
           * page while it is not zero. `alert` colors it as a problem.
           */
          count: z
            .object({
              resource: z.string().min(1),
              alert: z.boolean().optional(),
            })
            .optional(),
        }),
      )
      .min(1),
  }),
);

export type AdapterNavigation = z.infer<typeof adapterNavigationSchema>;
