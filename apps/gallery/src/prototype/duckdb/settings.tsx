/* How the instance is set, and the secrets it reaches other systems with. */
import { Button, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { type Field, RecordTable } from "../shared/record-table";
import { type Setting, SettingsList } from "../shared/settings-list";
import { Act, IconButton, Panel, Tabs } from "../shared/ui";
import { secrets, settings } from "./instance";
import { FormDialog, Header } from "./parts";

function Edit({ item, onClose }: { item: Setting; onClose: () => void }) {
  const [value, setValue] = useState(item.value);
  return (
    <FormDialog
      title={`Set ${item.name}`}
      description={item.description}
      confirm="Set"
      ready={value !== item.value}
      onSubmit={() => notify.success(`${item.name} set (prototype)`)}
      onClose={onClose}
    >
      <label className="ax-field">
        <span>Value</span>
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
      </label>
    </FormDialog>
  );
}

function Values() {
  const [editing, setEditing] = useState<Setting>();
  return (
    <>
      <SettingsList
        id="dk"
        settings={settings.map((item) => ({ ...item, kind: item.scope }))}
        kindNames={{ GLOBAL: "Global", LOCAL: "This session" }}
        actions={(item) => (
          <span className="ax-row-actions">
            <IconButton
              icon="edit"
              label={`Set ${item.name}`}
              onClick={() => setEditing(item)}
            />
            <Act
              iconOnly
              icon="history"
              label="Reset"
              title={`Reset ${item.name}?`}
              description="It goes back to DuckDB's default."
            />
          </span>
        )}
      />
      {editing ? (
        <Edit item={editing} onClose={() => setEditing(undefined)} />
      ) : null}
    </>
  );
}

function NewSecret({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({
    name: "",
    type: "s3",
    keyId: "",
    secret: "",
    scope: "",
  });
  const field = (id: keyof typeof form, label: string, hidden = false) => (
    <label className="ax-field">
      <span>{label}</span>
      <input
        type={hidden ? "password" : "text"}
        value={form[id]}
        onChange={(event) => setForm({ ...form, [id]: event.target.value })}
        spellCheck={false}
        autoComplete="off"
      />
    </label>
  );
  return (
    <FormDialog
      title="New secret"
      confirm="Create secret"
      ready={Boolean(form.name && form.keyId && form.secret)}
      onSubmit={() => notify.success(`${form.name} created (prototype)`)}
      onClose={onClose}
    >
      <div className="dk-pair">
        {field("name", "Name")}
        <label className="ax-field">
          <span>Type</span>
          <select
            value={form.type}
            onChange={(event) => setForm({ ...form, type: event.target.value })}
          >
            <option value="s3">S3</option>
            <option value="gcs">Google Cloud Storage</option>
            <option value="r2">Cloudflare R2</option>
          </select>
        </label>
      </div>
      {field("keyId", "Key ID")}
      {field("secret", "Secret", true)}
      {field("scope", "Only for paths starting with (optional)")}
    </FormDialog>
  );
}

const secretFields: Field<(typeof secrets)[number]>[] = [
  {
    id: "name",
    header: "Name",
    width: "minmax(160px, 1fr)",
    cell: (item) => <strong>{item.name}</strong>,
  },
  { id: "type", header: "Type", width: "100px", cell: (item) => item.type },
  {
    id: "scope",
    header: "Used for",
    width: "minmax(0, 1fr)",
    cell: (item) => <code className="rx-engine">{item.scope || "-"}</code>,
  },
  {
    id: "actions",
    width: "40px",
    cell: (item) => (
      <span className="ax-row-actions">
        <Act
          iconOnly
          icon="trash"
          label="Drop secret"
          title={`Drop ${item.name}?`}
          description="Statements that need it will fail."
        />
      </span>
    ),
  },
];

function Secrets() {
  const [creating, setCreating] = useState(false);
  return (
    <Panel
      title="Secrets"
      aside={
        <Button
          variant="secondary"
          size="small"
          onClick={() => setCreating(true)}
        >
          <Glyph name="plus" size={13} />
          New secret
        </Button>
      }
      flush
    >
      {secrets.length ? (
        <RecordTable
          className="dk-secrets"
          items={secrets}
          fields={secretFields}
          keyOf={(item) => item.name}
          minWidth={540}
        />
      ) : (
        <p className="ax-muted rx-pad">No secrets.</p>
      )}
      {creating ? <NewSecret onClose={() => setCreating(false)} /> : null}
    </Panel>
  );
}

export function Settings() {
  const [tab, setTab] = useState("Settings");
  return (
    <>
      <Header art="deployment" title="Settings" />
      <Tabs tabs={["Settings", "Secrets"]} value={tab} onChange={setTab} />
      {tab === "Settings" ? <Values /> : <Secrets />}
    </>
  );
}
