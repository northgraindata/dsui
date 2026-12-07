import { z } from "zod";
import { detectedServiceSchema } from "../contract";
import type { Client } from "./client";
import { useResource } from "./client";
import { ui } from "./host-ui";
import { React } from "./react";

const settingsSchema = z.object({
  canAdd: z.boolean(),
  roots: z.array(z.string()),
});
const detectedSchema = z.array(detectedServiceSchema);
const addedSchema = z.object({ id: z.string() });

const METHODS = {
  local: "Project on this host",
  cloud: "dbt Cloud",
  push: "Artifacts from CI",
  unknown: "Unknown",
} as const;

/** The button and the dialog that add a project, from a connection or a folder. */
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
  const detected = useResource(client, "detected", undefined, detectedSchema);
  const [open, setOpen] = React.useState(false);
  const [path, setPath] = React.useState("");
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const pathId = React.useId();
  const nameId = React.useId();
  const services = detected.data ?? [];
  const canAdd = settings.data?.canAdd ?? false;
  if (!canAdd && services.length === 0) return null;
  const ready = path.trim().length > 0 && name.trim().length > 0;

  const submit = async (key: string, input: unknown) => {
    setBusy(key);
    try {
      const result = await client.executeAction({
        actionId: "add-project",
        input,
      });
      if (result.status !== "success")
        throw new Error(result.message ?? "Could not add the project");
      const { id } = addedSchema.parse(result.data);
      setOpen(false);
      setPath("");
      setName("");
      detected.reload();
      added(id);
    } catch (cause) {
      notify.error(
        cause instanceof Error ? cause.message : "Could not add the project",
      );
    } finally {
      setBusy(null);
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
        <div className="dx-form">
          {services.length > 0 && (
            <div className="dx-sources">
              <p className="dx-label">Connected to DSUI</p>
              {services.map((service) => (
                <div
                  className="dx-source"
                  key={service.serviceId}
                  data-usable={String(service.usable)}
                >
                  <span>
                    <strong>
                      {service.iconUrl && (
                        <img
                          src={service.iconUrl}
                          alt=""
                          width={18}
                          height={18}
                        />
                      )}
                      {service.name}
                    </strong>
                    <small>
                      {service.usable
                        ? METHODS[service.method]
                        : (service.reason ?? METHODS[service.method])}
                    </small>
                  </span>
                  {service.linkedProjectId ? (
                    <small>Added</small>
                  ) : (
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={!service.usable || busy !== null}
                      onClick={() =>
                        void submit(service.serviceId, {
                          serviceId: service.serviceId,
                        })
                      }
                    >
                      {busy === service.serviceId ? "Adding…" : "Use"}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
          {canAdd && (
            <form
              className="dx-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (ready && busy === null)
                  void submit("path", { name: name.trim(), path: path.trim() });
              }}
            >
              {services.length > 0 && (
                <p className="dx-label">Or a folder on the DSUI host</p>
              )}
              <div className="dx-field">
                <label htmlFor={pathId}>Folder</label>
                <Input
                  id={pathId}
                  value={path}
                  placeholder={`${settings.data?.roots[0] ?? "/path"}/analytics`}
                  disabled={busy !== null}
                  onChange={(event) => setPath(event.target.value)}
                />
              </div>
              <div className="dx-field">
                <label htmlFor={nameId}>Name</label>
                <Input
                  id={nameId}
                  value={name}
                  placeholder="Analytics"
                  disabled={busy !== null}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <footer>
                <Button type="submit" disabled={!ready || busy !== null}>
                  {busy === "path" ? "Adding…" : "Add folder"}
                </Button>
              </footer>
            </form>
          )}
        </div>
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
