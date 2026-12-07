/* How many nodes a command with a selection would run, before it starts. */
import type { View } from "./index.js";

export type PlannedCommand = "build" | "run" | "test" | "compile";

const BUILT = ["model", "seed", "snapshot"];

export function planOf(view: View, command: PlannedCommand, select: string) {
  // Without a manifest nothing can be counted, so nothing is claimed.
  if (!view.project) return { known: false, models: 0, tests: 0 };
  const picked = view.select(select);
  const models =
    command === "test"
      ? []
      : view.resources.filter(
          (item) =>
            BUILT.includes(item.type) &&
            item.materialized !== "ephemeral" &&
            (command !== "run" || item.type === "model") &&
            (!picked || picked.has(item.key)),
        );
  // dbt also selects a test by its own name or tag, apart from what it checks.
  const terms = select.split(/[\s,]+/);
  const named = new Set(terms);
  const tagged = new Set(
    terms.flatMap((term) => {
      // `1+tag:slow+` selects by the same tag; the pluses walk the graph.
      const tag = /^(?:\d*\+)?tag:(.+?)(?:\+\d*)?$/i.exec(term)?.[1];
      return tag ? [tag.toLowerCase()] : [];
    }),
  );
  const tests =
    command === "build" || command === "test"
      ? view.tests.filter(
          (item) =>
            !picked ||
            picked.has(item.resource) ||
            named.has(item.name) ||
            item.tags.some((tag) => tagged.has(tag.toLowerCase())),
        )
      : [];
  return { known: true, models: models.length, tests: tests.length };
}
