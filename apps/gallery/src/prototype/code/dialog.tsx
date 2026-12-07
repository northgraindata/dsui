/* Connecting code to a service: where it is, which part, and what to know. */
import { Button, Input, Modal, notify, Select } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { Segments } from "../shared/list";
import {
  branches,
  type Connection,
  folders,
  type Provider,
  providerNames,
  repositories,
  type Service,
} from "./data";
import { Source } from "./parts";

const providers: Provider[] = ["github", "gitlab", "local"];

export function ConnectDialog({
  service,
  connection,
  onClose,
}: {
  service: Service;
  connection?: Connection;
  onClose: () => void;
}) {
  const [provider, setProvider] = useState<Provider>(
    connection?.provider ?? "github",
  );
  const [repository, setRepository] = useState(connection?.repository ?? "");
  const [branch, setBranch] = useState(connection?.branch ?? "main");
  const [folder, setFolder] = useState(connection?.folder ?? "");
  const [name, setName] = useState(connection?.name ?? "");
  const [instructions, setInstructions] = useState(
    connection?.instructions ?? "",
  );
  const [checked, setChecked] = useState(false);
  const local = provider === "local";
  /* One repository and one folder always fail, to show how that looks. */
  const unreachable =
    repository === "acme/infra" || (local && !repository.startsWith("/srv/"));
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={connection ? "Edit connection" : "Connect source code"}
      description={service.name}
    >
      <div className="ax-app ax-modal cd-form">
        <Segments
          label="Source"
          value={provider}
          onChange={(next) => {
            setProvider(next);
            setRepository("");
            setChecked(false);
          }}
          options={providers.map((value) => ({
            value,
            label: providerNames[value],
          }))}
        />
        <div className="ax-field">
          <span>{local ? "Folder on the server" : "Repository"}</span>
          {local ? (
            <Input
              aria-label="Folder on the server"
              value={repository}
              placeholder="/srv/code/project"
              onChange={(event) => setRepository(event.target.value)}
            />
          ) : (
            <Select
              ariaLabel="Repository"
              placeholder="Choose a repository"
              value={repository}
              onValueChange={(value) => {
                setRepository(value);
                setChecked(false);
              }}
              options={repositories.map((value) => ({
                value,
                label: value,
                icon: <Source provider={provider} size={14} />,
              }))}
            />
          )}
        </div>
        {local ? null : (
          <div className="cd-two">
            <div className="ax-field">
              <span>Branch</span>
              <Select
                ariaLabel="Branch"
                value={branch}
                onValueChange={setBranch}
                options={branches.map((value) => ({ value, label: value }))}
              />
            </div>
            <div className="ax-field">
              <span>Folder</span>
              <Select
                ariaLabel="Folder"
                value={folder || "*"}
                onValueChange={(value) => setFolder(value === "*" ? "" : value)}
                options={folders.map((value) => ({
                  value: value || "*",
                  label: value || "Whole repository",
                }))}
              />
            </div>
          </div>
        )}
        <div className="ax-field">
          <span>Name (optional)</span>
          <Input
            aria-label="Name"
            value={name}
            placeholder={repository || "dbt models"}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="ax-field">
          <span>Instructions for AI (optional)</span>
          <textarea
            aria-label="Instructions"
            rows={3}
            value={instructions}
            placeholder="Context about this code and its relationship to the service."
            onChange={(event) => setInstructions(event.target.value)}
          />
        </div>
        {checked && unreachable ? (
          <p className="cd-error">
            Repository not found, or the token cannot read it.
          </p>
        ) : null}
        {checked && !unreachable ? (
          <p className="cd-checked">
            <Glyph name="check" size={14} />
            Reachable. {local ? "67 files found." : `184 files on ${branch}.`}
          </p>
        ) : null}
        <footer>
          <Button
            variant="secondary"
            disabled={!repository}
            onClick={() => setChecked(true)}
          >
            Check connection
          </Button>
          <span className="ax-grow" />
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!repository}
            onClick={() => {
              notify.success(
                connection ? "Connection saved" : "Code connected",
              );
              onClose();
            }}
          >
            {connection ? "Save changes" : "Connect"}
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
