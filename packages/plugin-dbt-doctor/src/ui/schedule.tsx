import { SCHEDULE_MINUTES, type Schedule } from "../contract";
import type { Client } from "./client";
import { when } from "./format";
import { ui } from "./host-ui";
import { React } from "./react";

const LABELS: Record<number, string> = {
  0: "Off",
  15: "15 minutes",
  60: "Hourly",
  360: "Every 6 hours",
  1440: "Daily",
};

export const scheduleLabel = (minutes: number) =>
  LABELS[minutes] ?? `Every ${minutes} minutes`;

/** Lets a person choose how often DSUI scans the project by itself. */
export function ScheduleControl({
  client,
  projectId,
  schedule,
  changed,
}: {
  client: Client;
  projectId: string;
  schedule: Schedule;
  changed: () => void;
}) {
  const { Panel, Segments, notify } = ui;
  const [pending, setPending] = React.useState<string>();
  const value = pending ?? String(schedule.intervalMinutes);
  return (
    <Panel
      title="Automatic scans"
      aside={
        <Segments
          label="How often to scan"
          value={value}
          options={SCHEDULE_MINUTES.map((minutes) => ({
            value: String(minutes),
            label: scheduleLabel(minutes),
          }))}
          onChange={async (next: string) => {
            setPending(next);
            try {
              const result = await client.executeAction({
                actionId: "set-schedule",
                input: { projectId, intervalMinutes: Number(next) },
              });
              if (result.status !== "success")
                throw new Error(
                  result.message ?? "Could not save the schedule",
                );
              changed();
            } catch (cause) {
              notify.error(
                cause instanceof Error
                  ? cause.message
                  : "Could not save the schedule",
              );
            } finally {
              setPending(undefined);
            }
          }}
        />
      }
    >
      <p className="dd-muted">
        {schedule.nextRunAt
          ? `The next scan starts ${when(schedule.nextRunAt)}.`
          : "DSUI only scans when you press Scan now."}
      </p>
    </Panel>
  );
}
