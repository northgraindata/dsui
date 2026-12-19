import type { Conversation } from "../agent/model";

type Service = { id: string; name: string };
type ToolRun = Conversation["tools"][number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function textField(value: Record<string, unknown>, key: string) {
  const field = value[key];
  return typeof field === "string" && field.trim()
    ? field.slice(0, 160)
    : undefined;
}

function toolActivity(tool: ToolRun, services: readonly Service[]) {
  const args = record(tool.input);
  const serviceId = textField(args, "serviceId");
  const service =
    services.find((item) => item.id === serviceId)?.name ?? serviceId;
  const scope = service ? ` for ${service}` : "";
  switch (tool.name) {
    case "list_actions":
      return `Discovering available actions${scope}`;
    case "execute_action": {
      const action =
        textField(args, "actionId")?.replace(/[-_]/g, " ") ?? "action";
      return `Running ${action}${scope}`;
    }
    case "list_services":
      return "Finding connected services";
    case "show_card":
      return "Drawing a card";
    case "fetch_url":
      return `Reading ${textField(args, "url") ?? "a web page"}`;
    case "read_attachment":
      return `Reading ${textField(args, "name") ?? "a file"}`;
    case "get_service_health":
      return `Checking service health${scope}`;
    case "list_events":
      return `Reading recent events${scope}`;
    case "list_resources":
      return `Discovering available resources${scope}`;
    case "query_resource": {
      const resourceId = textField(args, "resourceId");
      const resource = resourceId?.replace(/[-_]/g, " ") ?? "resource";
      const input = record(args.input);
      const table = textField(input, "table") ?? textField(input, "relation");
      const schema = textField(input, "schema");
      const target = table
        ? [schema, table].filter(Boolean).join(".")
        : undefined;
      return `Reading ${resource}${target ? ` for ${target}` : ""}${service ? ` from ${service}` : ""}`;
    }
    default:
      return "Working on your request";
  }
}

/** Report persisted tool activity without guessing which operation is running. */
export function activityMessage(
  tools: readonly ToolRun[],
  services: readonly Service[],
  hasText: boolean,
) {
  if (tools.some((tool) => tool.status === "waiting"))
    return "Waiting for your approval";
  const running = tools.filter((tool) => tool.status === "running");
  const latest = running.at(-1);
  if (latest) {
    const activity = toolActivity(latest, services);
    return running.length > 1
      ? `${activity} · ${running.length} tasks in progress`
      : activity;
  }
  if (hasText) return "Writing your response";
  return tools.length ? "Processing results" : "Understanding your request";
}

const sentence = (value: string) => value.replace(/[-_]/g, " ");

/** One finished or running tool call, said as a step the assistant took. */
export function stepOf(tool: ToolRun, services: readonly Service[]) {
  const args = record(tool.input);
  const serviceId = textField(args, "serviceId");
  const service = services.find((item) => item.id === serviceId);
  const where = service?.name ?? serviceId;
  const on = where ? ` on ${where}` : "";
  const named = (key: string, fallback: string) =>
    sentence(textField(args, key) ?? fallback);
  const titles: Record<string, string> = {
    list_services: "Looked up connected services",
    show_card: `Drew ${textField(args, "title") ?? "a card"}`,
    read_attachment: `Read ${textField(args, "name") ?? "a file"}`,
    fetch_url: `Read ${textField(args, "url") ?? "a web page"}`,
    list_plugins: "Looked up installed plugins",
    list_actions: `Looked up what can be done${on}`,
    list_resources: `Looked up what can be read${on}`,
    list_events: `Read recent events${on}`,
    get_service_health: `Checked health${on}`,
    query_resource: `Read ${named("resourceId", "a resource")}${where ? ` from ${where}` : ""}`,
    execute_action: `Ran ${named("actionId", "an action")}${on}`,
    execute_plugin_action: `Ran ${named("actionId", "an action")}`,
    query_plugin_resource: `Read ${named("resourceId", "a resource")}`,
  };
  // Until it has run, an action is named for what it would do, not as done.
  if (
    tool.status !== "completed" &&
    (tool.name === "execute_action" || tool.name === "execute_plugin_action")
  ) {
    const name = named("actionId", "an action");
    titles[tool.name] = `${name.charAt(0).toUpperCase()}${name.slice(1)}${on}`;
  }
  return {
    title: titles[tool.name] ?? `Used ${sentence(tool.name)}${on}`,
    result: {
      running: "Running",
      waiting: "Waiting for you",
      completed: "",
      declined: "Not run",
      error: "Failed",
    }[tool.status],
    serviceId: service?.id,
  };
}

/** What a step opens to: what was asked and what came back, kept short. */
export function stepDetail(tool: ToolRun) {
  const text = (value: unknown) =>
    typeof value === "string" ? value : JSON.stringify(value, null, 2);
  const detail = [tool.input, tool.output]
    .filter((value) => value !== undefined && value !== null)
    .map(text)
    .join("\n\n");
  return detail.length > 4000 ? `${detail.slice(0, 4000)}\n…` : detail;
}
