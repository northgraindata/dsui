import type { ActionPreviewInput } from "@northgraindata/dsui-plugin-sdk";
import { structuredPatch } from "diff";
import { readFile } from "./database";
import type { Connection } from "./model";
import { safePath } from "./paths";
import type { DraftChange } from "./publish";

type Database = Parameters<typeof readFile>[0];
type Change = NonNullable<ActionPreviewInput["changes"]>[number];

/** "northgrain/analytics" from any form of repository address. */
export function repositoryName(item: Pick<Connection, "repository">) {
  const parts = item.repository
    .replace(/\/+$/, "")
    .replace(/\.git$/, "")
    .split(/[/:]/)
    .filter(Boolean);
  return parts.slice(-2).join("/") || item.repository;
}

/** One file of the change as a unified diff against the file it replaces. */
export function fileChange(
  path: string,
  before: string | undefined,
  after: string | null,
): Change {
  let status: Change["status"] = "modified";
  if (after === null) status = "deleted";
  else if (before === undefined) status = "added";
  const patch = structuredPatch(path, path, before ?? "", after ?? "", "", "", {
    context: 3,
  });
  let added = 0;
  let removed = 0;
  const lines: string[] = [];
  for (const hunk of patch.hunks) {
    lines.push(
      `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`,
    );
    for (const line of hunk.lines) {
      if (line.startsWith("+")) added++;
      else if (line.startsWith("-")) removed++;
      lines.push(line);
    }
  }
  return { path, status, added, removed, diff: lines.join("\n") };
}

/**
 * What `open-draft-change` would publish: the files it would change, each
 * against the commit the change was written on.
 */
export function previewDraftChange(
  db: Database,
  item: Connection,
  input: DraftChange,
): ActionPreviewInput {
  // The snapshot is the base only while it is the commit the change was
  // written on; another commit would show changes that are not in it.
  const current = item.version === input.version;
  const decoder = new TextDecoder();
  const changes = input.changes.map(({ path, content }) => {
    const file = safePath(path);
    const base = current ? readFile(db, item.id, file) : undefined;
    // Without the file it replaces there is nothing honest to diff against.
    if (!current || (base && base.bytes.length < base.size))
      return {
        path: file,
        status: content === null ? "deleted" : "modified",
        added: 0,
        removed: 0,
        diff: "",
      } satisfies Change;
    return fileChange(
      file,
      base ? decoder.decode(base.bytes) : undefined,
      content,
    );
  });
  return {
    title: "Open a draft pull request",
    target: repositoryName(item),
    details: [
      { label: "Title", value: input.title },
      { label: "Into", value: item.branch },
      ...(input.body.trim()
        ? [{ label: "Description", value: input.body.trim() }]
        : []),
      ...(current
        ? []
        : [
            {
              label: "Note",
              value:
                "The repository changed after these files were read, so GitHub will refuse this change.",
            },
          ]),
    ],
    changes,
  };
}
