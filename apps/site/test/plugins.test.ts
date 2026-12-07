import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pluginSchema } from "../src/lib/plugin-schema";

const site = join(import.meta.dir, "..");
const content = join(site, "src/content/plugins");
const slugs = readdirSync(content).map((file) => file.replace(/\.json$/, ""));

test("every plugin in this repository is listed as open source", () => {
  const packages = readdirSync(join(site, "../../packages"))
    .filter((name) => name.startsWith("plugin-") && name !== "plugin-sdk")
    .map((name) => name.slice("plugin-".length));
  for (const slug of packages) {
    expect(slugs).toContain(slug);
    const { plan } = JSON.parse(
      readFileSync(join(content, `${slug}.json`), "utf8"),
    );
    expect(plan).toBe("open-source");
  }
});

test.each(slugs)("%s has a valid entry, icon and destination", (slug) => {
  const entry = pluginSchema.parse(
    JSON.parse(readFileSync(join(content, `${slug}.json`), "utf8")),
  );
  expect(existsSync(join(site, "public", entry.icon))).toBe(true);
  if (entry.link.kind === "docs") {
    const page = join(site, "../docs/content/docs", `${entry.link.href}.mdx`);
    expect(existsSync(page)).toBe(true);
  }
});
