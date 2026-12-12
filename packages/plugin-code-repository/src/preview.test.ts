import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import { database, publishSnapshot } from "./database";
import type { Connection } from "./model";
import { fileChange, previewDraftChange, repositoryName } from "./preview";

const version = "a".repeat(40);

describe("draft change preview", () => {
  it("counts and shows the changed lines", () => {
    const change = fileChange(
      "m.sql",
      "select 1\nfrom a\n",
      "select 2\nfrom a\n",
    );
    expect(change).toMatchObject({ status: "modified", added: 1, removed: 1 });
    expect(change.diff).toContain("-select 1\n+select 2\n from a");
    expect(fileChange("new.sql", undefined, "x\n")).toMatchObject({
      status: "added",
      added: 1,
      removed: 0,
    });
    expect(fileChange("old.sql", "x\n", null)).toMatchObject({
      status: "deleted",
      added: 0,
      removed: 1,
    });
  });

  it("names the repository however it was written", () => {
    expect(
      repositoryName({
        repository: "https://github.com/northgrain/analytics.git",
      }),
    ).toBe("northgrain/analytics");
    expect(
      repositoryName({ repository: "git@github.com:northgrain/analytics" }),
    ).toBe("northgrain/analytics");
  });

  it("diffs against the snapshot only while it is the commit the change was written on", () => {
    const db = database({
      storage: { openDatabase: () => new Database(":memory:") },
    } as never);
    const item = {
      id: "c1",
      serviceId: "repo",
      provider: "github",
      repository: "https://github.com/northgrain/analytics",
      branch: "main",
      folder: "",
      revision: 1,
      status: "ready",
      lastAttemptAt: null,
      lastFetchedAt: null,
      error: null,
      version,
    } as unknown as Connection;
    const bytes = new TextEncoder().encode("select 1\n");
    publishSnapshot(db, item, [{ path: "m.sql", bytes, size: bytes.length }]);
    const input = {
      title: "Select 2",
      body: "",
      version,
      changes: [{ path: "m.sql", content: "select 2\n" }],
    };
    const preview = previewDraftChange(db, item, input);
    expect(preview.target).toBe("northgrain/analytics");
    expect(preview.details).toEqual([
      { label: "Title", value: "Select 2" },
      { label: "Into", value: "main" },
    ]);
    expect(preview.changes?.[0]?.diff).toContain("+select 2");
    const moved = previewDraftChange(
      db,
      { ...item, version: "b".repeat(40) },
      input,
    );
    expect(moved.changes?.[0]?.diff).toBe("");
    expect(moved.details?.at(-1)?.label).toBe("Note");
  });
});
