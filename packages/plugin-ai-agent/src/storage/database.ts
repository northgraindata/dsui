import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import { PluginRequestError } from "@northgraindata/dsui-plugin-sdk";
import { type ApprovalMode, approvalModes } from "../agent/approvals";
import {
  type Config,
  type Conversation,
  conversationSchema,
} from "../agent/model";
import type { DraftAttachment } from "../attachments/attachments";

export function owner(context: PluginContext<Config>): string {
  const principal = context.access.principal?.();
  if (!principal) throw new PluginRequestError("Sign in to use the agent", 403);
  return principal.id;
}
/**
 * Whose conversations the signed-in person sees: their own, and for
 * administrators also the chat bot's channel threads, never its DMs.
 */
function visible(context: PluginContext<Config>) {
  const id = owner(context);
  const role = context.access.principal?.()?.role;
  if (role !== "owner" && role !== "admin")
    return { sql: "owner_id=?", values: [id] };
  // The bot's identity ends with its role, which may have changed over time.
  const bot = `plugin:${context.pluginId}:bot:`;
  return {
    sql: "(owner_id=? OR (substr(owner_id, 1, length(?))=? AND json_extract(data, '$.source.direct')=0))",
    values: [id, bot, bot],
  };
}
function database(context: PluginContext<Config>) {
  const db = context.storage.openDatabase("conversations");
  db.exec(
    "CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS conversations_owner ON conversations(owner_id, updated_at);",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS attachments (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, data TEXT NOT NULL); CREATE INDEX IF NOT EXISTS attachments_conversation ON attachments(conversation_id);",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS approval_modes (owner_id TEXT PRIMARY KEY, mode TEXT NOT NULL);",
  );
  return db;
}
export function approvalMode(
  context: PluginContext<Config>,
  ownerId: string,
): ApprovalMode {
  const stored = database(context)
    .query<{ mode: string }, [string]>(
      "SELECT mode FROM approval_modes WHERE owner_id=?",
    )
    .get(ownerId)?.mode;
  // Anything unreadable, or no longer allowed, falls back to asking.
  const preset = context.config.fullAccess ? "all" : "ask";
  const mode = approvalModes.find((item) => item === stored) ?? preset;
  return mode === "all" && !context.config.allowAutoMode ? "ask" : mode;
}
export function setApprovalMode(
  context: PluginContext<Config>,
  mode: ApprovalMode,
) {
  database(context)
    .query(
      "INSERT INTO approval_modes VALUES (?, ?) ON CONFLICT(owner_id) DO UPDATE SET mode=excluded.mode",
    )
    .run(owner(context), mode);
}
export function save(
  context: PluginContext<Config>,
  conversation: Conversation,
  attachments: readonly DraftAttachment[] = [],
) {
  const db = database(context);
  const write = () => {
    db.query(
      "INSERT INTO conversations VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at",
    ).run(
      conversation.id,
      conversation.ownerId,
      JSON.stringify(conversation),
      new Date().toISOString(),
    );
    for (const attachment of attachments)
      db.query(
        "INSERT INTO attachments (id, conversation_id, data) VALUES (?, ?, ?)",
      ).run(attachment.id, conversation.id, attachment.data);
  };
  if (attachments.length) db.transaction(write)();
  else write();
}

export function readAttachmentData(
  context: PluginContext<Config>,
  conversationId: string,
  attachmentId: string,
) {
  const { sql, values } = visible(context);
  const row = database(context)
    .query<{ data: string }, string[]>(
      `SELECT attachments.data FROM attachments JOIN conversations ON conversations.id = attachments.conversation_id WHERE attachments.id = ? AND conversations.id = ? AND ${sql.replaceAll("owner_id", "conversations.owner_id").replace("json_extract(data,", "json_extract(conversations.data,")}`,
    )
    .get(attachmentId, conversationId, ...values);
  if (!row) throw new PluginRequestError("Attachment not found", 404);
  return row.data;
}
export function read(context: PluginContext<Config>, id: string): Conversation {
  const { sql, values } = visible(context);
  const row = database(context)
    .query<{ data: string }, string[]>(
      `SELECT data FROM conversations WHERE id=? AND ${sql}`,
    )
    .get(id, ...values);
  if (!row) throw new PluginRequestError("Conversation not found", 404);
  return conversationSchema.parse(JSON.parse(row.data));
}
/** A long task's own conversation, which no person owns: read by the task's id. */
export function readSession(
  context: PluginContext<Config>,
  id: string,
  taskId: string,
): Conversation | undefined {
  const row = database(context)
    .query<{ data: string }, [string]>(
      "SELECT data FROM conversations WHERE id=?",
    )
    .get(id);
  if (!row) return undefined;
  const conversation = conversationSchema.parse(JSON.parse(row.data));
  return conversation.step?.taskId === taskId ? conversation : undefined;
}
export async function history(context: PluginContext<Config>) {
  const { sql, values } = visible(context);
  const rows = database(context)
    .query<{ data: string }, string[]>(
      `SELECT data FROM conversations WHERE ${sql} AND json_extract(data, '$.step') IS NULL ORDER BY updated_at DESC LIMIT 50`,
    )
    .all(...values);
  const shown: Array<{
    id: string;
    title: string;
    status: Conversation["status"];
  }> = [];
  for (const row of rows) {
    const conversation = conversationSchema.parse(JSON.parse(row.data));
    try {
      for (const id of new Set(conversation.accessedServiceIds))
        await context.access.require(id, "inspect");
      for (const id of new Set(conversation.accessedPluginIds))
        if (!(await context.plugins.get(id)))
          throw new PluginRequestError("Plugin access is unavailable", 403);
      shown.push({
        id: conversation.id,
        title: conversation.title,
        status: conversation.status,
      });
    } catch {
      // A revoked service must also hide the conversation's title from history.
    }
  }
  return shown;
}
