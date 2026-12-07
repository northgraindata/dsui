import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  inline,
  parseChangelog,
  parseReleaseNotes,
} from "../src/lib/changelog";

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

test("generated release notes are grouped by commit type without authors", () => {
  const sections = parseReleaseNotes(`# DSUI v1

## Changes

- feat(web): clean up the home dashboard (DSUI-186) — [kluczi](https://github.com/kluczi) ([aac76fd](https://github.com/x/commit/aac76fd))
- fix: keep scores off home (#12) — [a](https://github.com/a) ([f9db9a4](https://github.com/x/commit/f9db9a4))
- docs(dagster): document lineage — [a](https://github.com/a) ([1](https://github.com/x/commit/1))

## Run with Docker
- not a change
`);
  expect(sections.map((s) => s.title)).toEqual(["Added", "Changed", "Fixed"]);
  expect(sections[0]?.changes[0]?.text).toBe("Clean up the home dashboard");
  expect(sections[2]?.changes[0]?.text).toBe("Keep scores off home");
  expect(sections[1]?.changes[0]?.text).toBe("Document lineage");
});
