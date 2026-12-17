/** Calls that belong to a person or to a plugin's own code, never the model. */
const OWN = ["run-step", "post-progress"];
const PROVIDER = ["task-gate", "answer-from-chat"];
/** A step reports through its task, not to channels of its own choosing. */
const NOT_IN_STEPS = ["run-task", "post-update"];

export function forbiddenCall(
  plugins: { own: string; tasks: string },
  tool: string,
  raw: unknown,
  inStep: boolean,
) {
  if (tool !== "execute_plugin_action") return;
  const { pluginId, actionId } = Object(raw) as Record<string, unknown>;
  const id = String(actionId);
  const forbidden =
    (pluginId === plugins.own &&
      (OWN.includes(id) || (inStep && NOT_IN_STEPS.includes(id)))) ||
    (pluginId === plugins.tasks && PROVIDER.includes(id));
  return forbidden ? "The assistant may not call this action." : undefined;
}
