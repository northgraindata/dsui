import {
  type OutputCommand,
  outputCommandSchema,
  type ScheduleRule,
  scheduleRuleInputSchema,
  schedulesSchema,
} from "../contract";
import { type Client, useResource } from "./client";
import { CommandPicker, commandSummary } from "./command-picker";
import { when } from "./format";
import { ui } from "./host-ui";
import { React } from "./react";

function label({ rule }: ScheduleRule) {
  return rule.kind === "daily"
    ? `Every day at ${rule.time}`
    : `Every ${rule.intervalMinutes} ${rule.intervalMinutes === 1 ? "minute" : "minutes"}`;
}

function ScheduleForm({
  schedule,
  timeZone,
  saving,
  cancel,
  save,
}: {
  schedule?: ScheduleRule;
  timeZone: string;
  saving: boolean;
  cancel: () => void;
  save: (rule: ScheduleRule["rule"], commands: OutputCommand[]) => void;
}) {
  const { Button, Input, Select } = ui;
  const [commands, setCommands] = React.useState<OutputCommand[]>([
    ...(schedule?.commands ?? outputCommandSchema.options),
  ]);
  const frequencyId = React.useId();
  const valueId = React.useId();
  const [kind, setKind] = React.useState(schedule?.rule.kind ?? "interval");
  const [interval, setInterval] = React.useState(
    schedule?.rule.kind === "interval"
      ? String(schedule.rule.intervalMinutes)
      : "15",
  );
  const [time, setTime] = React.useState(
    schedule?.rule.kind === "daily" ? schedule.rule.time : "15:00",
  );
  const parsed = scheduleRuleInputSchema.safeParse(
    kind === "daily"
      ? { kind, time }
      : {
          kind,
          intervalMinutes: interval === "" ? undefined : Number(interval),
        },
  );
  return (
    <form
      className="dx-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed.success && commands.length > 0) save(parsed.data, commands);
      }}
    >
      <div className="dx-field">
        <label htmlFor={frequencyId}>Frequency</label>
        <Select
          id={frequencyId}
          value={kind}
          disabled={saving}
          options={[
            { value: "interval", label: "Every N minutes" },
            { value: "daily", label: "Every day at" },
          ]}
          onValueChange={(value) =>
            setKind(value === "daily" ? "daily" : "interval")
          }
        />
      </div>
      {kind === "interval" ? (
        <div className="dx-field">
          <label htmlFor={valueId}>Minutes</label>
          <Input
            id={valueId}
            type="number"
            min={1}
            max={1440}
            step={1}
            required
            value={interval}
            disabled={saving}
            onChange={(event) => setInterval(event.target.value)}
          />
        </div>
      ) : (
        <div className="dx-field">
          <label htmlFor={valueId}>Time ({timeZone})</label>
          <Input
            id={valueId}
            type="time"
            required
            value={time}
            disabled={saving}
            onChange={(event) => setTime(event.target.value)}
          />
        </div>
      )}
      <CommandPicker
        commands={commands}
        disabled={saving}
        change={setCommands}
      />
      <footer>
        <Button
          type="button"
          variant="secondary"
          disabled={saving}
          onClick={cancel}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={saving || !parsed.success || commands.length === 0}
        >
          {saving ? "Saving…" : "Save schedule"}
        </Button>
      </footer>
    </form>
  );
}

export function Schedules({
  client,
  projectId,
  changed,
}: {
  client: Client;
  projectId: string;
  changed: () => void;
}) {
  const { Button, ConfirmDialog, Modal, Panel, RecordRows, notify } = ui;
  const schedules = useResource(
    client,
    "schedules",
    { projectId },
    schedulesSchema,
  );
  const [editor, setEditor] = React.useState<ScheduleRule | "new">();
  const [removing, setRemoving] = React.useState<ScheduleRule>();
  const [saving, setSaving] = React.useState(false);
  const data = schedules.data;

  const update = async (
    actionId: "save-schedule" | "delete-schedule",
    input: object,
  ) => {
    setSaving(true);
    try {
      const result = await client.executeAction({
        actionId,
        input: { projectId, ...input },
      });
      if (result.status !== "success")
        throw new Error(result.message ?? "Could not update the schedule");
      schedules.reload();
      changed();
      setEditor(undefined);
      setRemoving(undefined);
    } catch (cause) {
      notify.error(
        cause instanceof Error
          ? cause.message
          : "Could not update the schedule",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      title="Schedules"
      flush={!!data?.rules.length}
      aside={
        <Button
          size="small"
          variant="secondary"
          disabled={!data || saving}
          onClick={() => setEditor("new")}
        >
          Add schedule
        </Button>
      }
    >
      {schedules.error && (
        <p role="alert" className="dx-error">
          {schedules.error}
        </p>
      )}
      {!data && !schedules.error && <p role="status">Loading schedules…</p>}
      {data?.rules.length === 0 && (
        <p className="dx-muted">No scheduled runs.</p>
      )}
      {!!data?.rules.length && (
        <RecordRows
          items={data.rules}
          keyOf={(item) => item.id}
          minWidth={420}
          columns={[
            {
              id: "rule",
              header: "Schedule",
              width: "minmax(160px, 1fr)",
              cell: (item) => (
                <>
                  {label(item)}
                  <span className="dx-sub">
                    {commandSummary(item.commands)}
                  </span>
                  <span className="dx-sub">
                    {item.nextRunAt
                      ? `Next ${when(item.nextRunAt, data.timeZone)}`
                      : "Paused"}
                  </span>
                </>
              ),
            },
            {
              id: "actions",
              width: "auto",
              cell: (item) => (
                <div className="dx-two">
                  <Button
                    size="small"
                    variant="ghost"
                    disabled={saving}
                    onClick={() => setEditor(item)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="small"
                    variant="ghost"
                    disabled={saving}
                    onClick={() =>
                      void update("save-schedule", {
                        id: item.id,
                        rule: item.rule,
                        enabled: !item.enabled,
                      })
                    }
                  >
                    {item.enabled ? "Pause" : "Resume"}
                  </Button>
                  <Button
                    size="small"
                    variant="ghost"
                    disabled={saving}
                    onClick={() => setRemoving(item)}
                  >
                    Remove
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}
      <Modal
        open={data !== undefined && editor !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditor(undefined);
        }}
        title={editor === "new" ? "Add schedule" : "Edit schedule"}
        description="Due schedules for the same project run as one check."
      >
        {data && editor && (
          <ScheduleForm
            key={editor === "new" ? "new" : editor.id}
            schedule={editor === "new" ? undefined : editor}
            timeZone={data.timeZone}
            saving={saving}
            cancel={() => setEditor(undefined)}
            save={(rule, commands) =>
              void update(
                "save-schedule",
                editor === "new"
                  ? { rule, commands, enabled: true }
                  : { id: editor.id, rule, commands, enabled: editor.enabled },
              )
            }
          />
        )}
      </Modal>
      <ConfirmDialog
        open={removing !== undefined}
        onOpenChange={(open) => {
          if (!open) setRemoving(undefined);
        }}
        title={removing ? `Remove "${label(removing)}"?` : "Remove schedule?"}
        description="The project stops running this check on its own. Past runs stay."
        confirmLabel="Remove schedule"
        tone="danger"
        onConfirm={() =>
          removing && update("delete-schedule", { id: removing.id })
        }
      />
    </Panel>
  );
}
