import type { Conversation } from "../agent/model";

type Tool = Conversation["tools"][number];

/** `list_services x2, get_service_health, execute_action (failed)`: what was called, in order of first use. */
export function toolSummary(tools: readonly Tool[]): string {
  const seen = new Map<string, { calls: number; failed: number }>();
  for (const tool of tools) {
    const entry = seen.get(tool.name) ?? { calls: 0, failed: 0 };
    entry.calls += 1;
    if (tool.status === "error" || tool.status === "declined")
      entry.failed += 1;
    seen.set(tool.name, entry);
  }
  if (!seen.size) return "no tools";
  return [...seen]
    .map(
      ([name, { calls, failed }]) =>
        `${name}${calls > 1 ? ` x${calls}` : ""}${failed ? ` (${failed} failed)` : ""}`,
    )
    .join(", ");
}

/**
 * A small line under an answer for people who asked to see how it was made:
 * which version answered, with which model, and which tools it called.
 */
export function debugFooter(options: {
  provider: "slack" | "discord";
  version: string;
  model: string;
  tools: readonly Tool[];
}): string {
  const line = `debug: DSUI ${options.version} · ${options.model} · ${toolSummary(options.tools)}`;
  // Discord has a small-text line; Slack gets italics.
  return options.provider === "discord" ? `-# ${line}` : `_${line}_`;
}
