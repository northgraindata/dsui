import type { ModelMessage } from "ai";

/** About 60 thousand tokens: below this nothing is touched, so the cache stays warm. */
const START_CHARS = 240_000;
/** The newest tool results are kept whole. */
const KEEP_RECENT = 10;
/** Results this short are not worth cutting. */
const SHORT = 600;

const size = (value: unknown) => JSON.stringify(value)?.length ?? 0;

/**
 * A long run re-sends every tool result on every call. Once the history is
 * large, the older results are replaced by a line that says they were left out
 * and can be fetched again, the way a person closes a tab they can reopen.
 * Returns the same array when there is nothing to do.
 */
export function pruneOldResults(messages: ModelMessage[]): ModelMessage[] {
  if (size(messages) < START_CHARS) return messages;
  const tools = messages.flatMap((message, index) =>
    message.role === "tool" ? [index] : [],
  );
  const old = new Set(tools.slice(0, Math.max(0, tools.length - KEEP_RECENT)));
  if (!old.size) return messages;
  let changed = false;
  const pruned = messages.map((message, index) => {
    if (message.role !== "tool" || !old.has(index)) return message;
    return {
      ...message,
      content: message.content.map((part) => {
        if (part.type !== "tool-result") return part;
        const length = size(part.output);
        if (length <= SHORT) return part;
        changed = true;
        return {
          ...part,
          output: {
            type: "text" as const,
            value: `[An earlier result of ${length} characters was left out to save space. Call the tool again if you need it.]`,
          },
        };
      }),
    };
  });
  return changed ? (pruned as ModelMessage[]) : messages;
}
