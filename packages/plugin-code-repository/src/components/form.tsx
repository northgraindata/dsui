/* Connecting code to a service: where it is, which part, and what to know. */
import { z } from "zod";
import type { Connection, ConnectionInput } from "../model";
import { ui } from "./host-ui";
import { type Provider, providerNames } from "./parts";
import { React } from "./react";
import { action, type Client, type overviewSchema } from "./shared";

const WHOLE = "*";

export function ConnectDialog({
  client,
  serviceId,
  serviceName,
  item,
  providers,
  onClose,
  onSaved,
}: {
  client: Client;
  serviceId: string;
  serviceName: string;
  item?: Connection | undefined;
  providers: z.infer<typeof overviewSchema>["providers"];
  onClose: () => void;
  onSaved: () => void;
}) {
  const offered = (["github", "gitlab", "local"] as const).filter((provider) =>
    provider === "local"
      ? providers.local
      : provider !== "gitlab" || providers.gitlab.length > 0,
  );
  const [value, setValue] = React.useState<ConnectionInput>(
    () =>
      item ?? {
        serviceId,
        name: "",
        provider: offered[0] ?? "github",
        repository: "",
        instance: providers.gitlab[0]?.id ?? "gitlab",
        branch: "",
        folder: "",
        instructions: "",
      },
  );
  const [branches, setBranches] = React.useState<string[]>([]);
  const [folders, setFolders] = React.useState<string[]>([]);
  const [checked, setChecked] = React.useState<{
    key: string;
    files: number;
  }>();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const { Button, Input, Modal, Segments, Select } = ui;
  const local = value.provider === "local";
  const sourceKey = JSON.stringify([
    value.provider,
    value.instance,
    value.repository,
    value.branch,
    value.folder,
  ]);
  const verified = checked?.key === sourceKey ? checked : undefined;
  const ready = Boolean(
    value.repository.trim() && (local || value.branch.trim()),
  );
  const change = (patch: Partial<ConnectionInput>) => {
    setValue((previous) => ({ ...previous, ...patch }));
    setError(undefined);
    if (
      patch.provider !== undefined ||
      patch.repository !== undefined ||
      patch.instance !== undefined
    ) {
      setBranches([]);
      setFolders([]);
    }
    if (patch.branch !== undefined) setFolders([]);
  };
  const attempt = async (work: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : fallback);
    } finally {
      setBusy(false);
    }
  };
  const loadBranches = () => {
    if (local || !value.repository.trim() || branches.length) return;
    void attempt(async () => {
      const found = z
        .array(z.string())
        .parse(await action(client, "branches", value));
      setBranches(found);
      if (!value.branch && found[0])
        change({ branch: found.includes("main") ? "main" : found[0] });
    }, "Could not list branches");
  };
  const loadFolders = () => {
    if (!ready || folders.length) return;
    void attempt(async () => {
      setFolders(
        z.array(z.string()).parse(await action(client, "folders", value)),
      );
    }, "Could not list folders");
  };
  const check = async () => {
    const result = z
      .object({ files: z.number() })
      .parse(await action(client, "check", value));
    setChecked({ key: sourceKey, files: result.files });
  };
  const folderOptions = [...new Set([value.folder, ...folders])].filter(
    Boolean,
  );
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={item ? "Edit connection" : "Connect source code"}
      description={serviceName}
    >
      <form
        className="cr-form"
        onSubmit={(event) => {
          event.preventDefault();
          void attempt(async () => {
            if (!verified) await check();
            await action(client, "save", value);
            onSaved();
          }, "Could not save repository");
        }}
      >
        <div className="cr-scroll">
          <div>
            <Segments<Provider>
              label="Source"
              value={value.provider}
              onChange={(provider) =>
                change({ provider, repository: "", branch: "", folder: "" })
              }
              options={offered.map((provider) => ({
                value: provider,
                label: providerNames[provider],
              }))}
            />
          </div>
          {value.provider === "gitlab" && providers.gitlab.length > 1 && (
            <div className="cr-field">
              <span>GitLab instance</span>
              <Select
                ariaLabel="GitLab instance"
                value={value.instance}
                onValueChange={(instance) => change({ instance })}
                options={providers.gitlab.map((entry) => ({
                  value: entry.id,
                  label: entry.url,
                }))}
              />
            </div>
          )}
          <div className="cr-field">
            <span>{local ? "Folder on the server" : "Repository"}</span>
            <Input
              aria-label={local ? "Folder on the server" : "Repository"}
              value={value.repository}
              placeholder={
                local ? "/srv/code/project" : "organization/repository"
              }
              onChange={(event) =>
                change({
                  repository: event.target.value,
                  branch: "",
                  folder: "",
                })
              }
              onBlur={loadBranches}
            />
          </div>
          <div className="cr-two">
            {!local && (
              <div className="cr-field">
                <span>Branch</span>
                {branches.length ? (
                  <Select
                    ariaLabel="Branch"
                    value={value.branch}
                    onValueChange={(branch) => change({ branch })}
                    options={branches.map((entry) => ({
                      value: entry,
                      label: entry,
                    }))}
                  />
                ) : (
                  <Input
                    aria-label="Branch"
                    value={value.branch}
                    placeholder="main"
                    onChange={(event) => change({ branch: event.target.value })}
                  />
                )}
              </div>
            )}
            <div className="cr-field">
              <span>Folder</span>
              {/* Folders are listed once the source is known. */}
              {/* biome-ignore lint/a11y/noStaticElementInteractions: loads the list as the select is reached */}
              <span onFocus={loadFolders} onPointerEnter={loadFolders}>
                <Select
                  ariaLabel="Folder"
                  value={value.folder || WHOLE}
                  onValueChange={(folder) =>
                    change({ folder: folder === WHOLE ? "" : folder })
                  }
                  options={[
                    { value: WHOLE, label: "Whole repository" },
                    ...folderOptions.map((entry) => ({
                      value: entry,
                      label: entry,
                    })),
                  ]}
                />
              </span>
            </div>
          </div>
          <div className="cr-field">
            <span>Name (optional)</span>
            <Input
              aria-label="Name"
              maxLength={120}
              value={value.name}
              placeholder={value.repository || "dbt models"}
              onChange={(event) => change({ name: event.target.value })}
            />
          </div>
          <div className="cr-field">
            <span>Instructions for AI (optional)</span>
            <textarea
              aria-label="Instructions"
              rows={3}
              maxLength={50000}
              value={value.instructions}
              placeholder="Context about this code and its relationship to the service."
              onChange={(event) => change({ instructions: event.target.value })}
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="cr-error">
            {error}
          </p>
        )}
        {verified && !error && (
          <p className="cr-checked" role="status">
            Reachable. {verified.files.toLocaleString("en-US")}{" "}
            {verified.files === 1 ? "file" : "files"}.
          </p>
        )}
        <footer>
          <Button
            type="button"
            variant="secondary"
            className="cr-start"
            disabled={busy || !ready}
            onClick={() => void attempt(check, "Could not check connection")}
          >
            Check connection
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !ready}>
            {item ? "Save changes" : "Connect"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
