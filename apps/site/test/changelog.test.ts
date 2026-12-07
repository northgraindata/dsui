import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inline, parseChangelog } from "../src/lib/changelog";

test("a changelog becomes releases with sections and changes", () => {
  const releases = parseChangelog(`# Changelog

Intro of the file.

## [Unreleased]

### Added

- First thing.
- Second thing that
  wraps onto a line.

## [0.1.0] - 2026-09-22

This is a note.

### Fixed

- A fix.
`);
  expect(releases.map((release) => release.version)).toEqual([
    "Unreleased",
    "0.1.0",
  ]);
  expect(releases[0]?.sections[0]?.changes.map((c) => c.text)).toEqual([
    "First thing.",
    "Second thing that wraps onto a line.",
  ]);
  expect(releases[1]?.date).toBe("2026-09-22");
  expect(releases[1]?.intro).toEqual(["This is a note."]);
});

test("inline text keeps code and links and escapes everything else", () => {
  expect(inline("Use `dsui <x>` and [docs](https://example.com/a)")).toBe(
    'Use <code>dsui &lt;x&gt;</code> and <a href="https://example.com/a" target="_blank" rel="noopener noreferrer">docs</a>',
  );
  expect(inline("[x](javascript:alert(1))")).toBe("[x](javascript:alert(1))");
});

test("the repository changelog parses and has releases", () => {
  const source = readFileSync(
    join(import.meta.dir, "../../../CHANGELOG.md"),
    "utf8",
  );
  expect(parseChangelog(source).length).toBeGreaterThan(0);
});
