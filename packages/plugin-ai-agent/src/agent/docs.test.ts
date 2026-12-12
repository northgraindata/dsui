import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  DOCS_INDEX,
  DOCS_SOURCE,
  readDocs,
  renderIndex,
} from "../../scripts/generate-docs-index";
import { readDoc, searchDocs } from "./docs";
import { docsIndex } from "./docs-index.generated";

describe("documentation index", () => {
  test("the committed index matches the documentation source", () => {
    // Fails when a page changed without `bun run docs:index`, so the assistant never reads stale docs.
    const committed = readFileSync(DOCS_INDEX, "utf8");
    expect(committed).toBe(renderIndex(readDocs(DOCS_SOURCE)));
  });

  test("every page has a title and a body", () => {
    expect(docsIndex.length).toBeGreaterThan(20);
    for (const page of docsIndex) {
      expect(page.title.length).toBeGreaterThan(0);
      expect(page.body.length).toBeGreaterThan(0);
      expect(page.path.includes(".md")).toBe(false);
    }
  });
});

describe("searching the documentation", () => {
  test("a title match ranks above a body match", () => {
    const matches = searchDocs("plugin sdk", 5);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0]?.path).toContain("plugin-sdk");
  });

  test("every word must appear in a page", () => {
    expect(searchDocs("zzzz-no-such-word", 5)).toEqual([]);
    for (const match of searchDocs("adapter plugin", 10)) {
      const page = readDoc(match.path);
      const text =
        `${page?.title} ${page?.description} ${page?.body}`.toLowerCase();
      expect(text).toContain("adapter");
      expect(text).toContain("plugin");
    }
  });

  test("the limit applies and an empty query finds nothing", () => {
    expect(searchDocs("dsui", 2).length).toBeLessThanOrEqual(2);
    expect(searchDocs("   ", 5)).toEqual([]);
  });

  test("a found page can be read in full", () => {
    const [first] = searchDocs("plugin", 1);
    expect(first).toBeDefined();
    expect(readDoc(first?.path ?? "")?.body).toContain("plugin");
    expect(readDoc("no/such/page")).toBeUndefined();
  });
});
