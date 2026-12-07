import type { PluginStorage } from "@northgraindata/dsui-plugin-sdk";

type Database = ReturnType<PluginStorage["openDatabase"]>;

const MIGRATIONS = [
  {
    version: 1,
    name: "projects and scans",
    up: (database: Database) => {
      database.exec(`
        CREATE TABLE projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          path TEXT NOT NULL,
          service_id TEXT
        );
        CREATE TABLE scans (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          status TEXT NOT NULL,
          message TEXT NOT NULL,
          created_at TEXT NOT NULL,
          started_at TEXT,
          finished_at TEXT,
          score INTEGER,
          label TEXT,
          errors INTEGER NOT NULL DEFAULT 0,
          warnings INTEGER NOT NULL DEFAULT 0,
          files INTEGER NOT NULL DEFAULT 0,
          report TEXT
        );
        CREATE INDEX scans_by_project ON scans (project_id, created_at DESC);
      `);
    },
  },
  {
    version: 2,
    name: "scan schedules",
    up: (database: Database) => {
      database.exec(`
        CREATE TABLE schedules (
          project_id TEXT PRIMARY KEY,
          interval_minutes INTEGER NOT NULL,
          next_run_at INTEGER NOT NULL
        );
        CREATE INDEX schedules_by_due ON schedules (next_run_at);
      `);
    },
  },
];

export function database(storage: PluginStorage): Database {
  if (!storage.migrate)
    throw new Error(
      "The dbt Doctor plugin needs a DSUI host with plugin migrations",
    );
  return storage.migrate("dbt-doctor", MIGRATIONS);
}
