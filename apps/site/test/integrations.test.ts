import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { integrationSchema } from "../src/lib/integration-schema";
import { stackPresets } from "../src/lib/stack-presets";

const site = join(import.meta.dir, "..");
const content = join(site, "src/content/integrations");
const slugs = readdirSync(content).map((file) => file.replace(/\.json$/, ""));

test("every adapter in this repository is listed", () => {
  const adapters = readdirSync(join(site, "../../packages"))
    .filter((name) => name.startsWith("adapter-") && name !== "adapter-sdk")
    .map((name) => name.slice("adapter-".length));
  expect(adapters.filter((adapter) => !slugs.includes(adapter))).toEqual([]);
});

test.each(slugs)("%s has a valid entry and its artwork", (slug) => {
  const entry = integrationSchema.parse(
    JSON.parse(readFileSync(join(content, `${slug}.json`), "utf8")),
  );
  for (const path of [
    entry.logo,
    `/assets/integrations/${slug}-card.webp`,
    ...(entry.picker ? [`/assets/integrations/${slug}.webp`] : []),
  ]) {
    expect(existsSync(join(site, "public", path))).toBe(true);
  }
  expect(
    existsSync(join(site, "../docs/content/docs", `${entry.docs}.mdx`)),
  ).toBe(true);
});

test("the stack picker stays small and covers every preset", () => {
  const offered = slugs.filter(
    (slug) =>
      JSON.parse(readFileSync(join(content, `${slug}.json`), "utf8")).picker,
  );
  expect(offered.length).toBeLessThanOrEqual(8);
  for (const { tools } of stackPresets) {
    expect(tools.filter((tool) => !offered.includes(tool))).toEqual([]);
  }
});
