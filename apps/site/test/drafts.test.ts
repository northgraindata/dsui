import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { draftPaths } from "../src/lib/drafts";

const source = (path: string) =>
  readFileSync(join(import.meta.dir, "..", path), "utf8");

if (draftPaths.length > 0) {
  test.each([...draftPaths])(
    "the %s draft stays out of search results",
    (path) => {
      expect(source(`src/pages${path}index.astro`)).toMatch(/\snoindex[\s>]/);
    },
  );
}

test("the sitemap leaves drafts out", () => {
  expect(source("src/pages/sitemap.xml.ts")).toContain(
    "!draftPaths.includes(path)",
  );
});
