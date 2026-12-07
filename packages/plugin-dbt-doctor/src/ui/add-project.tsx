import { z } from "zod";
import { detectedServiceSchema, projectSettingsSchema } from "../contract";
import { type Client, useResource } from "./client";
import { ui } from "./host-ui";
import { React } from "./react";

const detectedSchema = z.array(detectedServiceSchema);
const addedSchema = z.object({ id: z.string() });

const METHODS = {
  local: "Project on this host",
  cloud: "dbt Cloud",
  push: "Artifacts from CI",
  unknown: "Unknown",
} as const;

async function add(client: Client, input: unknown): Promise<string> {
  const result = await client.executeAction({
    actionId: "add-project",
    input,
  });
  if (result.status !== "success")
    throw new Error(result.message ?? "Could not add the project");
  return addedSchema.parse(result.data).id;
}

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
    projectSettingsSchema,
  );
  const detected = useResource(client, "detected", undefined, detectedSchema);
  const [open, setOpen] = React.useState(false);
  const [path, setPath] = React.useState("");
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const pathId = React.useId();
  const nameId = React.useId();
  const services = detected.data ?? [];
  const canAddByPath = settings.data?.canAddByPath ?? false;
  if (!canAddByPath && services.length === 0) return null;

  const submit = async (key: string, input: unknown) => {
    setBusy(key);
    try {
      const id = await add(client, input);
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
  const ready = path.trim().length > 0 && name.trim().length > 0;

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Add project
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Add project"
        description="dbt Doctor only reads the project files. It never changes them."
      >
        <div className="dd-form">
          {services.length > 0 && (
            <div className="dd-sources">
              <p className="dd-label">Connected to DSUI</p>
              {services.map((service) => (
                <div
                  className="dd-source"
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
                    <span className="dd-muted">Added</span>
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
          {canAddByPath && (
            <form
              className="dd-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (ready && busy === null)
                  void submit("path", {
                    name: name.trim(),
                    path: path.trim(),
                  });
              }}
            >
              <p className="dd-label">A folder on the DSUI host</p>
              <div className="dd-field">
                <label htmlFor={pathId}>Folder with dbt_project.yml</label>
                <Input
                  id={pathId}
                  value={path}
                  placeholder="/path/to/dbt-project"
                  disabled={busy !== null}
                  onChange={(event) => setPath(event.target.value)}
                />
              </div>
              <div className="dd-field">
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
        description="DSUI forgets this project and its scans. The dbt project itself is not touched."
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
