import type { EarlierMessage } from "./transports/types";

/** Posted by the bot; everything above it is left out of what the bot reads around a question. */
export const CLEAR_MARKER =
  "Context cleared. I will ignore the messages above this one.";

const COMMAND = /^\/?(clear|reset|forget|zapomnij|wyczy[sś][cć])[.!]*$/i;

/** True for a message that is only the word asking to start over. */
export function isClearCommand(text: string): boolean {
  return COMMAND.test(text.trim());
}

/** Only what came after the last time the context was cleared. */
export function afterClear(
  earlier: readonly EarlierMessage[],
): EarlierMessage[] {
  let at = -1;
  earlier.forEach((item, index) => {
    if (item.author === "you" && item.text.includes(CLEAR_MARKER)) at = index;
  });
  return earlier.slice(at + 1);
}
