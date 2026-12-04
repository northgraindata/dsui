import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import * as components from "../src/components";

// The web app compiles only the files directly in `components/`; anything
// deeper would be loaded from the adapter's own bundle, where hooks fail.
test("every component's entry sits directly in components/", () => {
  const paths = Object.values(components).map((create) => {
    const node = (create as (props: never) => unknown)({} as never);
    return (node as { props: { path: string } }).props.path;
  });
  expect(paths.length).toBeGreaterThan(0);
  for (const path of paths) {
    expect(path).toMatch(/^\.\/components\/[\w-]+\.tsx$/);
    expect(existsSync(join(import.meta.dir, "../src", path))).toBe(true);
  }
});
