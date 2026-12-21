import { actionPreviewSchema, z } from "@northgraindata/dsui-plugin-sdk";
import { attachmentSchema, MAX_ATTACHMENTS } from "../attachments/attachments";
import { messageReplySchema } from "../chat/replies";
import { modelConnectionSchema, namedModelSchema } from "./model-config";

const chatSchema = z
  .object({
    /** What chat users may do when an authentication plugin is enabled. */
    role: z.enum(["viewer", "operator", "admin"]).default("viewer"),
    /** Channel ids; empty means every channel the bot was added to, and DMs. */
    allowedChannels: z.array(z.string().min(1)).default([]),
    slack: z
      .object({ botToken: z.string().min(1), appToken: z.string().min(1) })
      .optional(),
    discord: z.object({ botToken: z.string().min(1) }).optional(),
    /** Bots held by someone else; DSUI Cloud writes this. Own bots win. */
    relay: z
      .object({
        url: z.string().url(),
        secret: z.string().min(1),
        workspaceId: z.string().min(1),
        providers: z.array(z.enum(["slack", "discord"])).default([]),
      })
      .optional(),
  })
  .default({});

const tasksSchema = z
  .object({
    /** The plugin that keeps long-running tasks. */
    plugin: z.string().min(1).default("ai-employees-pro"),
    /** What a task step may do; its provider also checks the task's owner. */
    role: z.enum(["viewer", "operator", "admin"]).default("operator"),
  })
  .default({});

export const configSchema = z.object({
  chat: chatSchema,
  tasks: tasksSchema,
  model: modelConnectionSchema.default({}),
  models: z
    .array(namedModelSchema)
    .max(20)
    .default([])
    .refine(
      (models) =>
        new Set(models.map((model) => model.key)).size === models.length,
      "Model keys must be unique",
    ),
  maxToolCalls: z.number().int().min(1).max(100).default(20),
  timeoutSeconds: z.number().int().min(10).max(600).default(120),
  /** Lets the assistant read public web pages, such as a vendor's API docs. */
  allowWebFetch: z.boolean().default(true),
  /** Search the web in long tasks, where the model provider offers it. */
  allowWebSearch: z.boolean().default(true),
  allowActionExecution: z.boolean().default(true),
  /** False keeps everyone from turning on "Always allow". */
  allowAutoMode: z.boolean().default(true),
  /**
   * Nothing waits for approval: the default in the web app, and what a chat
   * does. Tasks nobody typed still run only what was agreed for them.
   */
  fullAccess: z.boolean().default(false),
  requestsPerMinute: z.number().int().min(1).max(60).default(5),
  sensitiveColumns: z
    .array(z.string().min(1))
    .default([
      "email",
      "phone",
      "phone_number",
      "address",
      "ssn",
      "date_of_birth",
      "credit_card",
      "card_number",
      "first_name",
      "last_name",
    ]),
});
export type Config = z.infer<typeof configSchema>;
export const toolNames = [
  "list_skills",
  "read_skill",
  "search_docs",
  "read_docs",
  "fetch_url",
  "list_services",
  "list_plugins",
  "search_workspace_resources",
  "get_service_health",
  "list_events",
  "list_resources",
  "query_resource",
  "read_resources_batch",
  "list_actions",
  "execute_action",
  "list_plugin_resources",
  "query_plugin_resource",
  "list_plugin_actions",
  "execute_plugin_action",
  "show_card",
] as const;
export function availableToolNames(allowActionExecution: boolean) {
  return toolNames.filter(
    (name) =>
      allowActionExecution ||
      (name !== "execute_action" && name !== "execute_plugin_action"),
  );
}
export const toolDescriptions = {
  read_attachment:
    "Read more of an attached text file or spreadsheet: a range of lines, or the lines containing a text. Pass next as from to go on.",
  show_card:
    "Show numbers you already read as a DSUI-styled picture under your answer: a chart (comparison or trend), a KPI (one to four key numbers with their change), lineage (what feeds what, what broke or a change reaches) or data quality (a measure against its usual range). Use only values from tool results.",
  list_skills: "List plugin-provided task guides and when to use them.",
  read_skill: "Read one plugin-provided Markdown task guide by its exact ID.",
  search_docs:
    "Search the DSUI documentation: how DSUI, its adapters and plugins work, and how to set them up. Returns the best pages with a snippet each. Read one with read_docs.",
  read_docs:
    "Read one DSUI documentation page by the path search_docs returned.",
  fetch_url:
    "Read a public web page or JSON endpoint as text: a vendor's API documentation, a changelog, an error message's explanation. To search the web, fetch https://html.duckduckgo.com/html/?q=<words>. Pass the next value as from to read on. Never put workspace data, names or secrets in the URL.",
  list_services:
    "List services available to the current user in this workspace.",
  list_plugins: "List plugins visible to the current user in this workspace.",
  search_workspace_resources:
    "Search resource IDs and descriptions across a bounded page of visible services. Use nextOffset within the page, then nextCursor for the next service page. Discover the selected resource to get its input schema.",
  get_service_health: "Check a service's reachability and health checks.",
  list_events: "Read recorded DSUI events. This does not start monitoring.",
  list_resources:
    "List a service's declared resources and input schemas. Follow nextCursor to discover all resources.",
  query_resource: "Query one declared service resource with its input.",
  read_resources_batch:
    "Query up to five independent service resources concurrently. Use for comparisons, not dependent reads.",
  list_actions:
    "List a service's declared actions and input schemas. Follow nextCursor for more.",
  execute_action:
    "Execute a declared service action with its input. Requires execute permission. A person may be asked first and reads your summary to decide.",
  list_plugin_resources:
    "List a plugin's declared resources and input schemas.",
  query_plugin_resource:
    "Query a declared plugin resource with its input. Requires inspect permission.",
  list_plugin_actions:
    "List a plugin's declared actions, input schemas, and permissions.",
  execute_plugin_action:
    "Execute a declared plugin action with its input. The host checks its declared permission. A person may be asked first and reads your summary to decide.",
};
export const messageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  replyTo: messageReplySchema.optional(),
  model: z.object({ provider: z.string(), id: z.string() }).optional(),
  attachments: z.array(attachmentSchema).max(MAX_ATTACHMENTS).default([]),
  createdAt: z.string(),
});
export const toolRunSchema = z.object({
  id: z.string(),
  messageId: z.string().optional(),
  name: z.string(),
  input: z.unknown(),
  output: z.unknown().optional(),
  status: z.enum(["running", "waiting", "completed", "declined", "error"]),
  /** Set when a person was asked before the action ran. */
  approval: z
    .object({
      safe: z.boolean(),
      /** The assistant's own account of what the action does and why. */
      summary: z.string().optional(),
      /** What the action says it would do, when it can tell. */
      preview: actionPreviewSchema.optional(),
    })
    .optional(),
});
export const conversationSchema = z.object({
  id: z.string(),
  ownerId: z.string(),
  title: z.string(),
  /** Set when the conversation is a Slack or Discord thread. */
  source: z
    .object({
      provider: z.enum(["slack", "discord"]),
      channelId: z.string(),
      direct: z.boolean(),
    })
    .optional(),
  /** Set for a task step, which is not a chat of anyone's. */
  step: z.object({ taskId: z.string() }).optional(),
  /** What a long task wrote down for itself, to start from after an interruption. */
  notes: z.string().optional(),
  modelKey: z.string().optional(),
  serviceIds: z.array(z.string()),
  accessedServiceIds: z.array(z.string()).default([]),
  accessedPluginIds: z.array(z.string()).default([]),
  status: z.enum(["idle", "running", "error"]),
  error: z.string().optional(),
  messages: z.array(messageSchema),
  tools: z.array(toolRunSchema),
});
export type Conversation = z.infer<typeof conversationSchema>;
