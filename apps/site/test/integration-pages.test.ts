import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  integrationPageSchema,
  shotPath,
} from "../src/lib/integration-page-schema";

const site = join(import.meta.dir, "..");
const content = join(site, "src/content/integration-pages");
const slugsIn = (directory: string, extension: string) =>
  readdirSync(join(site, directory)).map((file) =>
    file.slice(0, -extension.length),
  );
const listed = slugsIn("src/content/integrations", ".json");
const slugs = slugsIn("src/content/integration-pages", ".yaml");
const read = (slug: string) =>
  integrationPageSchema.parse(
    Bun.YAML.parse(readFileSync(join(content, `${slug}.yaml`), "utf8")),
  );

test("every adapter in this repository has its own page", () => {
  const adapters = readdirSync(join(site, "../../packages"))
    .filter((name) => name.startsWith("adapter-") && name !== "adapter-sdk")
    .map((name) => name.slice("adapter-".length));
  expect(adapters.filter((adapter) => !slugs.includes(adapter))).toEqual([]);
});

test.each(slugs)("%s is listed, illustrated and linked correctly", (slug) => {
  const page = read(slug);
  expect(listed).toContain(slug);
  for (const index of page.shots.keys()) {
    expect(existsSync(join(site, "public", shotPath(slug, index)))).toBe(true);
  }
  for (const related of page.together) {
    expect(related.slug).not.toBe(slug);
    expect(listed).toContain(related.slug);
  }
});

test("no two pages compete with the same title, heading or description", () => {
  const pages = slugs.map(read);
  for (const key of ["seoTitle", "heading", "description"] as const) {
    expect(new Set(pages.map((page) => page[key])).size).toBe(pages.length);
  }
});
