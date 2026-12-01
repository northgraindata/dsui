import { type Category, categories } from "./integration-schema";

/** The part of the WebMCP API this site uses. It is not in the DOM types yet. */
export interface ModelContext {
  registerTool(tool: SiteTool, options: { signal: AbortSignal }): unknown;
}

export interface SiteTool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<
      string,
      { type: "string"; enum: string[]; description: string }
    >;
    required?: string[];
    additionalProperties: false;
  };
  annotations?: { readOnlyHint: boolean };
  execute(input: Record<string, unknown>): Promise<unknown>;
}

export interface Listing {
  slug: string;
  name: string;
  tagline: string;
}

export interface Catalog {
  integrations: (Listing & { category: Category })[];
  plugins: (Listing & { plan: "open-source" | "cloud" })[];
}

/** The tools an AI agent in the visitor's browser can call on this site. */
export function siteTools(
  catalog: Catalog,
  origin: string,
  navigate: (url: string) => void,
): SiteTool[] {
  const url = (path: string) => new URL(path, origin).href;
  const pages: Record<string, string> = {
    home: "/",
    integrations: "/integrations/",
    plugins: "/product/",
    deployments: "/deployments/",
    quickstart: "/docs/getting-started/quickstart",
    documentation: "/docs",
  };
  return [
    {
      name: "list_integrations",
      description:
        "List the data tools that DSUI connects to, with a page about each one.",
      inputSchema: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: Object.keys(categories),
            description: "Only list integrations of this kind.",
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async ({ category }) =>
        catalog.integrations
          .filter((entry) => !category || entry.category === category)
          .map(({ slug, name, tagline, category }) => ({
            name,
            category,
            description: tagline,
            url: url(`/integrations/${slug}/`),
          })),
    },
    {
      name: "list_plugins",
      description:
        "List DSUI plugins, and whether each is open source or part of DSUI Cloud.",
      inputSchema: {
        type: "object",
        properties: {
          plan: {
            type: "string",
            enum: ["open-source", "cloud"],
            description: "Only list plugins of this plan.",
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: async ({ plan }) =>
        catalog.plugins
          .filter((entry) => !plan || entry.plan === plan)
          .map(({ slug, name, tagline, plan }) => ({
            name,
            plan,
            description: tagline,
            url: url(`/product/${slug}/`),
          })),
    },
    {
      name: "open_page",
      description:
        "Open one of the main DSUI pages or its documentation in this tab.",
      inputSchema: {
        type: "object",
        properties: {
          page: {
            type: "string",
            enum: Object.keys(pages),
            description: "The page to open.",
          },
        },
        required: ["page"],
        additionalProperties: false,
      },
      execute: async ({ page }) => {
        if (typeof page !== "string" || !Object.hasOwn(pages, page)) {
          throw new Error(`Unknown page: ${String(page)}`);
        }
        const target = url(pages[page] as string);
        navigate(target);
        return { opened: target };
      },
    },
  ];
}
