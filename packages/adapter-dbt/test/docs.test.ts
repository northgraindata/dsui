import { describe, expect, test } from "bun:test";
import { docsHtml } from "../src/docs/html";
import { parseDocs } from "../src/docs/model";
import { coverage, layersOf, readmeOf } from "../src/docs/shared";
import { parseProject } from "../src/project";
import catalog from "./artifacts/catalog.json";
import manifest from "./artifacts/manifest.json";

const docs = parseDocs(parseProject(manifest, catalog), manifest, catalog);
const named = (name: string) => {
  const found = docs.resources.find((item) => item.name === name);
  if (!found) throw new Error(`No ${name}`);
  return found;
};

describe("documentation from real artifacts", () => {
  test("reads what dbt 1.12 wrote", () => {
    expect(docs.projectName).toBe("shop");
    expect(docs.adapterType).toBe("duckdb");
    expect(docs.overview).not.toBe("");
    const dim = named("dim_customers");
    expect(dim.relation).toBe("shop.main.dim_customers");
    expect(dim.access).toBe("protected");
    expect(dim.contract).toBe(false);
    expect(dim.columns.length).toBeGreaterThan(0);
    const exposure = named("finance_dashboard");
    expect(exposure.exposure?.owner).toEqual({
      name: "Finance",
      email: "finance@example.com",
    });
    expect(exposure.exposure?.url).toBe("");
  });

  test("says what is not described", () => {
    const found = coverage(docs);
    expect(found.resources[0]).toBeLessThanOrEqual(found.resources[1]);
    expect(found.undocumented.length).toBe(
      found.resources[1] - found.resources[0],
    );
  });

  test("reads statistics under any adapter's names", () => {
    const key = named("fct_orders").key;
    const measured = parseDocs(parseProject(manifest, catalog), manifest, {
      nodes: {
        [key]: {
          stats: {
            num_rows: { value: "1200" },
            bytes: { value: 4096 },
            last_modified: { value: "2026-01-02 03:04:05" },
          },
        },
      },
    });
    expect(measured.resources.find((item) => item.key === key)?.stats).toEqual({
      rows: 1200,
      bytes: 4096,
      modified: "2026-01-02 03:04:05",
    });
  });

  test("an overview without a heading takes the project's name", () => {
    expect(readmeOf("- a list", "shop")).toEqual({
      title: "shop",
      lead: "",
      rest: "- a list",
    });
  });

  test("a heading needs no empty line after it, as in Markdown", () => {
    expect(
      readmeOf("# Shop\nThe shop's models.\n## Start\n- a\n- b", "x"),
    ).toEqual({
      title: "Shop",
      lead: "The shop's models.",
      rest: "## Start\n\n- a\n- b",
    });
  });

  test("folders that depend on each other both ways have no order", () => {
    expect(
      layersOf([
        { key: "a", folder: "x", deps: ["b"] },
        { key: "b", folder: "y", deps: [] },
        { key: "c", folder: "y", deps: ["a"] },
      ]).ordered,
    ).toBe(false);
  });
});

describe("the exported file", () => {
  const hostile = {
    ...docs,
    resources: docs.resources.map((item) => ({
      ...item,
      description: '<script>alert(1)</script> and <img src=x onerror="a()">',
      exposure: item.exposure && {
        ...item.exposure,
        url: "javascript:alert(1)",
      },
    })),
  };

  test("keeps markup in the project as text", () => {
    const html = docsHtml(hostile);
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("default-src 'none'");
  });

  test("holds SQL and statistics only on request", () => {
    expect(docsHtml(docs)).not.toContain("SQL as written");
    const key = named("fct_orders").key;
    const html = docsHtml(docs, {
      sql: new Map([[key, { raw: "select secret", compiled: "" }]]),
    });
    expect(html).toContain("select secret");
  });

  test("can hold one page alone", () => {
    const html = docsHtml(docs, { only: named("fct_orders").key });
    expect(html.match(/<section /g)).toHaveLength(1);
    expect(() => docsHtml(docs, { only: "model.shop.absent" })).toThrow();
  });
});
