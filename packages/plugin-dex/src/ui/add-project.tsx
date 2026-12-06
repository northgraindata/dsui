import { z } from "zod";
import type { Client } from "./client";
import { useResource } from "./client";
import { ui } from "./host-ui";
import { React } from "./react";

const settingsSchema = z.object({
  canAdd: z.boolean(),
  roots: z.array(z.string()),
});
const addedSchema = z.object({ id: z.string() });

/** The button and the form that add a project; hidden when adding is off. */
export function AddProject({
  client,
  added,
}: {
  client: Client;
  added: (projectId: string) => void;
}) {
  const { Button, Input, Modal, notify } = ui;
  const settings = useResource(
    client,
    "project-settings",
    undefined,
    settingsSchema,
  );
  const [open, setOpen] = React.useState(false);
  const [path, setPath] = React.useState("");
  const [name, setName] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const pathId = React.useId();
  const nameId = React.useId();
  if (!settings.data?.canAdd) return null;
  const ready = path.trim().length > 0 && name.trim().length > 0;

  const submit = async () => {
    setSaving(true);
    try {
      const result = await client.executeAction({
        actionId: "add-project",
        input: { name: name.trim(), path: path.trim() },
      });
      if (result.status !== "success")
        throw new Error(result.message ?? "Could not add the project");
      const { id } = addedSchema.parse(result.data);
      setOpen(false);
      setPath("");
      setName("");
      added(id);
    } catch (cause) {
      notify.error(
        cause instanceof Error ? cause.message : "Could not add the project",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Add project
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Add project"
        description="Dex must already be set up in the folder, and Dex only reads the warehouse it connects to."
      >
        <form
          className="dx-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !saving) void submit();
          }}
        >
          <div className="dx-field">
            <label htmlFor={pathId}>Folder</label>
            <Input
              id={pathId}
              value={path}
              placeholder={`${settings.data.roots[0] ?? "/path"}/analytics`}
              disabled={saving}
              onChange={(event) => setPath(event.target.value)}
            />
          </div>
          <div className="dx-field">
            <label htmlFor={nameId}>Name</label>
            <Input
              id={nameId}
              value={name}
              placeholder="Analytics"
              disabled={saving}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <footer>
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!ready || saving}>
              {saving ? "Adding…" : "Add project"}
            </Button>
          </footer>
        </form>
      </Modal>
    </>
  );
}

/** Removes a project that was added here; the folder is left alone. */
export function RemoveProject({
  client,
  projectId,
  name,
  removed,
}: {
  client: Client;
  projectId: string;
  name: string;
  removed: () => void;
}) {
  const { Button, ConfirmDialog, notify } = ui;
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Remove
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Remove ${name}?`}
        description="DSUI stops checking it and forgets its runs and schedules. The folder and the warehouse stay as they are."
        confirmLabel="Remove project"
        tone="danger"
        onConfirm={async () => {
          try {
            const result = await client.executeAction({
              actionId: "remove-project",
              input: { projectId },
            });
            if (result.status !== "success")
              throw new Error(result.message ?? "Could not remove the project");
            removed();
          } catch (cause) {
            notify.error(
              cause instanceof Error
                ? cause.message
                : "Could not remove the project",
            );
          }
        }}
      />
    </>
  );
}
