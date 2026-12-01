import { expect, test } from "bun:test";
import { type Catalog, siteTools } from "../src/lib/webmcp";

const catalog: Catalog = {
  integrations: [
    {
      slug: "dbt",
      name: "dbt",
      tagline: "Models.",
      category: "transformation",
    },
    { slug: "s3", name: "S3", tagline: "Objects.", category: "storage" },
  ],
  plugins: [
    { slug: "health", name: "Health", tagline: "Checks.", plan: "open-source" },
    { slug: "mcp", name: "MCP", tagline: "Clients.", plan: "cloud" },
  ],
};
const opened: string[] = [];
const tools = siteTools(catalog, "https://example.test", (url) =>
  opened.push(url),
);
const run = (name: string, input: Record<string, unknown>) => {
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) throw new Error(`No tool named ${name}`);
  return tool.execute(input);
};

test("integrations can be narrowed by category and link to their pages", async () => {
  expect(await run("list_integrations", {})).toHaveLength(2);
  expect(await run("list_integrations", { category: "storage" })).toEqual([
    {
      name: "S3",
      category: "storage",
      description: "Objects.",
      url: "https://example.test/integrations/s3/",
    },
  ]);
});

test("plugins can be narrowed by plan", async () => {
  expect(await run("list_plugins", { plan: "cloud" })).toEqual([
    {
      name: "MCP",
      plan: "cloud",
      description: "Clients.",
      url: "https://example.test/product/mcp/",
    },
  ]);
});

test("open_page only navigates to a known page", async () => {
  await run("open_page", { page: "quickstart" });
  expect(opened).toEqual([
    "https://example.test/docs/getting-started/quickstart",
  ]);
  for (const page of ["https://evil.test", "toString", undefined]) {
    expect(run("open_page", { page })).rejects.toThrow("Unknown page");
  }
  expect(opened).toHaveLength(1);
});
