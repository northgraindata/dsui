/* What is attached, what it takes on disk and what memory is used for. */
import { Button, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { bytes } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { type Field, RecordTable } from "../shared/record-table";
import { Bar } from "../shared/records";
import { Act, Panel } from "../shared/ui";
import { connection } from "./access";
import { MAIN } from "./catalog-data";
import {
  type Database,
  databases,
  memory,
  memoryUsed,
  temporaryFiles,
} from "./instance";
import { FormDialog, Header } from "./parts";

function Attach({ onClose }: { onClose: () => void }) {
  const [source, setSource] = useState("");
  const [alias, setAlias] = useState("");
  const [readOnly, setReadOnly] = useState(true);
  return (
    <FormDialog
      title="Attach database"
      confirm="Attach"
      ready={Boolean(source.trim() && alias.trim())}
      onSubmit={() => notify.success(`${alias} attached (prototype)`)}
      onClose={onClose}
    >
      <label className="ax-field">
        <span>
          Path or URI, as{" "}
          {connection === "quack" ? "the DuckDB server" : "the DSUI host"} sees
          it
        </span>
        <input
          value={source}
          onChange={(event) => setSource(event.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
      </label>
      <label className="ax-field">
        <span>Name</span>
        <input
          value={alias}
          onChange={(event) => setAlias(event.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
      </label>
      <label className="dk-check">
        <input
          type="checkbox"
          checked={readOnly}
          onChange={(event) => setReadOnly(event.target.checked)}
        />
        Read-only
      </label>
    </FormDialog>
  );
}

const databaseFields: Field<Database>[] = [
  {
    id: "name",
    header: "Database",
    width: "minmax(240px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <span className="rx-field-name">
          <strong>{item.name}</strong>
          {item.readOnly ? <b>Read-only</b> : null}
        </span>
        <small>{item.path}</small>
      </span>
    ),
  },
  {
    id: "size",
    header: "Size",
    width: "100px",
    cell: (item) => bytes(item.size),
  },
  {
    id: "free",
    header: "Free inside",
    width: "100px",
    cell: (item) => (item.free ? bytes(item.free) : "-"),
  },
  {
    id: "wal",
    header: "WAL",
    width: "100px",
    cell: (item) => (item.wal ? bytes(item.wal) : "-"),
  },
  {
    id: "actions",
    width: "76px",
    cell: (item) => (
      <span className="ax-row-actions">
        {item.readOnly ? null : (
          <Act
            iconOnly
            icon="check"
            label="Checkpoint"
            title={`Checkpoint ${item.name}?`}
            description="Writes what is in the WAL into the database file."
          />
        )}
        {item.name === MAIN ? null : (
          <Act
            iconOnly
            icon="close"
            label="Detach"
            title={`Detach ${item.name}?`}
            description="Statements can no longer reach it. Its file stays."
          />
        )}
      </span>
    ),
  },
];

function Databases() {
  if (!databases.length)
    return (
      <Panel>
        <p className="ax-muted">
          This database lives in memory. Nothing is kept when the connection
          closes.
        </p>
      </Panel>
    );
  return (
    <Panel title="Databases" flush>
      <RecordTable
        className="dk-databases"
        items={databases}
        fields={databaseFields}
        keyOf={(item) => item.name}
        minWidth={660}
      />
    </Panel>
  );
}

function Memory() {
  const share = memoryUsed / memory.limit;
  const most = Math.max(1, ...memory.byTag.map(([, used]) => used));
  return (
    <Panel
      title="Memory"
      aside={
        <span className="dk-limit">
          {bytes(memoryUsed)} of {bytes(memory.limit)}
        </span>
      }
    >
      <div className="dk-memory">
        <Bar
          share={share}
          tone={share > 0.85 ? "warn" : "accent"}
          label={`${Math.round(share * 100)}% of the memory limit`}
        />
        <dl>
          {memory.byTag.map(([tag, used]) => (
            <div key={tag}>
              <dt>{tag}</dt>
              <dd>
                <Bar share={used / most} label="Share of the largest use" />
              </dd>
              <dd>{bytes(used)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}

function Temporary() {
  if (!temporaryFiles.length) return null;
  return (
    <Panel title="Temporary files" flush>
      <RecordTable
        className="dk-temporary"
        items={temporaryFiles}
        fields={[
          {
            id: "path",
            width: "minmax(0, 1fr)",
            cell: (file) => <code>{file.path}</code>,
          },
          {
            id: "size",
            width: "100px",
            cell: (file) => (
              <span className="rx-right">{bytes(file.size)}</span>
            ),
          },
        ]}
        keyOf={(file) => file.path}
        headless
      />
    </Panel>
  );
}

export function Storage() {
  const [attaching, setAttaching] = useState(false);
  return (
    <>
      <Header
        art="storage"
        title="Storage"
        actions={
          <Button variant="secondary" onClick={() => setAttaching(true)}>
            <Glyph name="plus" />
            Attach database
          </Button>
        }
      />
      <Databases />
      <Memory />
      <Temporary />
      {attaching ? <Attach onClose={() => setAttaching(false)} /> : null}
    </>
  );
}
