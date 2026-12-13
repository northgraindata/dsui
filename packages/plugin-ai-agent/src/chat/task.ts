import { z } from "@northgraindata/dsui-plugin-sdk";

/** Where a task reports, and who answers for it. */
const place = {
  provider: z.enum(["slack", "discord"]),
  channelId: z.string().min(1).max(200),
  userId: z.string().min(1).max(200),
};

/** A turn nobody typed: another plugin asks for it and it reports to a channel. */
export const taskSchema = z.object({
  ...place,
  title: z.string().trim().min(1).max(100),
  prompt: z.string().trim().min(1).max(8_000),
  ref: z.string().min(1).max(200),
  /** Actions that run without a button, as agreed when the task was set up. */
  approved: z.array(z.string().max(300)).max(50).default([]),
});
export type Task = z.output<typeof taskSchema>;

export const updateSchema = z.object({
  ...place,
  text: z.string().trim().min(1).max(1_800),
  /** Notifies the person who set the task up. */
  mention: z.boolean(),
});
export type Update = z.output<typeof updateSchema>;

/** What a task answers when there is nothing worth a message. */
export const QUIET = "NOTHING_TO_REPORT";
/** How a task starts an answer that someone has to look at. */
export const ATTENTION = "NEEDS_ATTENTION:";

export type TaskOutcome = "quiet" | "reported" | "attention" | "failed";

export function readAnswer(text: string): {
  outcome: TaskOutcome;
  text: string;
} {
  const answer = text.trim();
  if (answer === QUIET) return { outcome: "quiet", text: "" };
  if (answer.startsWith(ATTENTION))
    return {
      outcome: "attention",
      text: answer.slice(ATTENTION.length).trim(),
    };
  return { outcome: "reported", text: answer };
}

/**
 * How `approved` names an action. A service and a plugin with the same id stay
 * apart, so agreeing to one never agrees to the other.
 */
export function actionKey(input: unknown) {
  const { serviceId, pluginId, actionId } = Object(input) as Record<
    string,
    unknown
  >;
  return pluginId === undefined
    ? `service:${String(serviceId)}/${String(actionId)}`
    : `plugin:${String(pluginId)}/${String(actionId)}`;
}
