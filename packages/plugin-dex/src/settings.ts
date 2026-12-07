import type { PluginStorage } from "@northgraindata/dsui-plugin-sdk";
import { database } from "./database.js";

/** Small values Dex keeps for itself, by name. */
export function readSetting(storage: PluginStorage, key: string) {
  const row = database(storage)
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get(key) as { value?: string } | undefined;
  return row?.value;
}

export function writeSetting(
  storage: PluginStorage,
  key: string,
  value: string,
) {
  database(storage)
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(key, value);
}

export function clearSetting(storage: PluginStorage, key: string) {
  database(storage).prepare("DELETE FROM settings WHERE key = ?").run(key);
}
