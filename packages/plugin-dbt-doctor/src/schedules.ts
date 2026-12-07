import type { PluginStorage } from "@northgraindata/dsui-plugin-sdk";
import type { Schedule } from "./contract.js";
import { database } from "./database.js";

const MINUTE = 60_000;

type Row = {
  project_id: string;
  interval_minutes: number;
  next_run_at: number;
};

const toSchedule = (row: Row): Schedule => ({
  intervalMinutes: row.interval_minutes,
  nextRunAt: new Date(row.next_run_at).toISOString(),
});

export function readSchedules(storage: PluginStorage): Map<string, Schedule> {
  return new Map(
    database(storage)
      .query("SELECT project_id, interval_minutes, next_run_at FROM schedules")
      .all()
      .map((row) => [(row as Row).project_id, toSchedule(row as Row)]),
  );
}

/** Turns the schedule on, or off with 0. The first scan is one interval away. */
export function saveSchedule(
  storage: PluginStorage,
  projectId: string,
  intervalMinutes: number,
  now = Date.now(),
): Schedule {
  const db = database(storage);
  if (intervalMinutes === 0) {
    db.query("DELETE FROM schedules WHERE project_id = ?").run(projectId);
    return { intervalMinutes, nextRunAt: null };
  }
  const nextRunAt = now + intervalMinutes * MINUTE;
  db.query(
    `INSERT INTO schedules (project_id, interval_minutes, next_run_at) VALUES (?, ?, ?)
     ON CONFLICT (project_id) DO UPDATE SET
       interval_minutes = excluded.interval_minutes, next_run_at = excluded.next_run_at`,
  ).run(projectId, intervalMinutes, nextRunAt);
  return { intervalMinutes, nextRunAt: new Date(nextRunAt).toISOString() };
}

/**
 * The projects whose scan is due. Each is moved one interval ahead of now in
 * the same step, so a slow or failed scan is never started twice and a host
 * that was off does not replay every missed run.
 */
export function claimDue(
  storage: PluginStorage,
  known: ReadonlySet<string>,
  now = Date.now(),
): string[] {
  const db = database(storage);
  return db
    .transaction(() => {
      const due = db
        .query(
          "SELECT project_id, interval_minutes, next_run_at FROM schedules WHERE next_run_at <= ?",
        )
        .all(now) as Row[];
      for (const row of due)
        db.query(
          "UPDATE schedules SET next_run_at = ? WHERE project_id = ?",
        ).run(now + row.interval_minutes * MINUTE, row.project_id);
      return due.map((row) => row.project_id);
    })
    .immediate()
    .filter((id) => known.has(id));
}
