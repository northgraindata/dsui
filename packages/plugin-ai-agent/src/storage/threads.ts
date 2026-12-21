import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import type { Config } from "../agent/model";

function database(context: PluginContext<Config>) {
  const db = context.storage.openDatabase("conversations");
  db.exec(
    "CREATE TABLE IF NOT EXISTS chat_threads (key TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, updated_at INTEGER NOT NULL);",
  );
  return db;
}

/** The conversation a chat message continues, unless it has been idle too long. */
export function findThread(
  context: PluginContext<Config>,
  key: string,
  maxIdleMs?: number,
) {
  const row = database(context)
    .query<{ conversation_id: string; updated_at: number }, [string]>(
      "SELECT conversation_id, updated_at FROM chat_threads WHERE key=?",
    )
    .get(key);
  if (!row || (maxIdleMs && Date.now() - row.updated_at > maxIdleMs)) return;
  return row.conversation_id;
}

export function linkThread(
  context: PluginContext<Config>,
  key: string,
  conversationId: string,
) {
  database(context)
    .query(
      "INSERT INTO chat_threads VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET conversation_id=excluded.conversation_id, updated_at=excluded.updated_at",
    )
    .run(key, conversationId, Date.now());
}

/** Ends the link, so the next message in this thread starts a new conversation. */
export function unlinkThread(context: PluginContext<Config>, key: string) {
  database(context).query("DELETE FROM chat_threads WHERE key=?").run(key);
}
