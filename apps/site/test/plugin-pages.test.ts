import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pluginPageSchema } from "../src/lib/plugin-page-schema";

const site = join(import.meta.dir, "..");
const slugsIn = (directory: string, extension: string) =>
  readdirSync(join(site, directory)).map((file) =>
    file.slice(0, -extension.length),
  );
const listed = slugsIn("src/content/plugins", ".json");
const slugs = slugsIn("src/content/plugin-pages", ".yaml");
const read = (slug: string) =>
  pluginPageSchema.parse(
    Bun.YAML.parse(
      readFileSync(join(site, `src/content/plugin-pages/${slug}.yaml`), "utf8"),
    ),
  );

test("every listed plugin has its own page and no page is orphaned", () => {
  expect(slugs.toSorted()).toEqual(listed.toSorted());
});

test.each(slugs)("%s links to real plugins and fits its plan", (slug) => {
  const page = read(slug);
  for (const other of page.worksWith) {
    expect(other.slug).not.toBe(slug);
    expect(listed).toContain(other.slug);
  }
  const { plan } = JSON.parse(
    readFileSync(join(site, `src/content/plugins/${slug}.json`), "utf8"),
  );
  // Open-source pages show how to turn the plugin on. Paid ones must not
  // publish configuration from the private repository.
  expect(page.setup !== undefined).toBe(plan === "open-source");
});

test("no two pages compete with the same title, heading or description", () => {
  const pages = slugs.map(read);
  for (const key of ["seoTitle", "heading", "description"] as const) {
    expect(new Set(pages.map((page) => page[key])).size).toBe(pages.length);
  }
});
