/* The server's replication, space, roles, extensions and settings. */
import { ExtensionList, type ExtensionRow } from "../shared/extension-list";
import { bytes, count, millis } from "../shared/format";
import { type Field, RecordTable } from "../shared/record-table";
import { Pill, Tiles } from "../shared/records";
import { SettingsList } from "../shared/settings-list";
import { stamp } from "../shared/time";
import { Act, Panel } from "../shared/ui";
import { items } from "./catalog-data";
import { Header, objectPath } from "./parts";
import {
  archiver,
  databaseSizes,
  disks,
  extensions,
  replicas,
  roles,
  settings,
  slots,
} from "./server";

type Replica = (typeof replicas)[number];
type Slot = (typeof slots)[number];

const replicaFields: Field<Replica>[] = [
  {
    id: "name",
    header: "Standby",
    width: "minmax(180px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>{item.client}</small>
      </span>
    ),
  },
  {
    id: "state",
    header: "State",
    width: "110px",
    cell: (item) => (
      <Pill
        tone={item.state === "streaming" ? "success" : "up_for_retry"}
        label={item.state}
      />
    ),
  },
  { id: "sync", header: "Sync", width: "70px", cell: (item) => item.sync },
  {
    id: "behind",
    header: "To replay",
    width: "100px",
    cell: (item) => bytes(item.behind),
  },
  {
    id: "lag",
    header: "Replay lag",
    width: "100px",
    cell: (item) => (
      <span className={item.replayMs > 60_000 ? "rx-bad" : undefined}>
        {millis(item.replayMs)}
      </span>
    ),
  },
];

const slotFields: Field<Slot>[] = [
  {
    id: "name",
    header: "Slot",
    width: "minmax(180px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>{item.type}</small>
      </span>
    ),
  },
  {
    id: "active",
    header: "Consumer",
    width: "120px",
    cell: (item) => (
      <Pill
        tone={item.active ? "success" : "failed"}
        label={item.active ? "Connected" : "None"}
      />
    ),
  },
  {
    id: "retained",
    header: "WAL kept",
    width: "100px",
    cell: (item) => (
      <span className={item.active ? undefined : "rx-bad"}>
        {bytes(item.retained)}
      </span>
    ),
  },
  {
    id: "status",
    header: "WAL status",
    width: "100px",
    cell: (item) => item.status,
  },
  {
    id: "actions",
    width: "40px",
    cell: (item) =>
      item.active ? null : (
        <Act
          iconOnly
          icon="trash"
          label="Drop slot"
          title={`Drop ${item.name}?`}
          description="The server can then remove the WAL it kept. Whatever read this slot cannot resume from where it stopped."
        />
      ),
  },
];

export function Replication() {
  return (
    <>
      <Header art="lineage" title="Replication" />
      <Panel title="Standbys" flush>
        <RecordTable
          items={replicas}
          fields={replicaFields}
          keyOf={(item) => item.name}
          minWidth={620}
        />
      </Panel>
      <Panel title="Replication slots" flush>
        <RecordTable
          className="pg-slots"
          items={slots}
          fields={slotFields}
          keyOf={(item) => item.name}
          minWidth={600}
        />
      </Panel>
      <Tiles
        items={[
          {
            label: "WAL segments archived",
            value: count(archiver.archived),
            note: `last ${stamp(archiver.lastArchived)}`,
          },
          {
            label: "Archive failures",
            value: archiver.failed.toLocaleString("en"),
            note: archiver.lastFailed
              ? `${archiver.lastFailedWal} · ${stamp(archiver.lastFailed)}`
              : "None",
          },
        ]}
      />
    </>
  );
}

const largest = items
  .filter((item) => item.size)
  .sort((a, b) => (b.size ?? 0) - (a.size ?? 0))
  .slice(0, 8);

const unused = items
  .flatMap((item) =>
    item.indexes
      .filter((index) => index.valid && !index.scans && !index.primary)
      .map((index) => ({ ...index, table: item })),
  )
  .sort((a, b) => b.size - a.size)
  .slice(0, 8);

export function Storage() {
  return (
    <>
      <Header art="storage" title="Storage" />
      <Tiles
        items={[
          {
            label: "All databases",
            value: bytes(databaseSizes.reduce((s, d) => s + d.size, 0)),
          },
          { label: "Write-ahead log", value: bytes(disks.wal) },
        ]}
      />
      <Panel title="Databases" flush>
        <RecordTable
          items={databaseSizes}
          fields={[
            {
              id: "name",
              header: "Database",
              width: "minmax(180px, 1fr)",
              cell: (item) => <strong>{item.name}</strong>,
            },
            {
              id: "owner",
              header: "Owner",
              width: "120px",
              cell: (item) => item.owner,
            },
            {
              id: "size",
              header: "Size",
              width: "100px",
              cell: (item) => bytes(item.size),
            },
            {
              id: "connections",
              header: "Connections",
              width: "100px",
              cell: (item) => item.connections,
            },
          ]}
          keyOf={(item) => item.name}
          minWidth={520}
        />
      </Panel>
      <div className="rx-columns">
        <Panel title="Largest objects" flush>
          <RecordTable
            items={largest}
            fields={[
              {
                id: "name",
                width: "minmax(0, 1fr)",
                cell: (item) => (
                  <span className="rx-two">
                    <strong>{item.name}</strong>
                    <small>
                      {item.database}.{item.schema}
                    </small>
                  </span>
                ),
              },
              {
                id: "size",
                width: "90px",
                cell: (item) => (
                  <span className="rx-right">{bytes(item.size ?? 0)}</span>
                ),
              },
            ]}
            keyOf={(item) => item.key}
            to={(item) => objectPath(item.key)}
            headless
          />
        </Panel>
        <Panel title="Indexes with no scans" flush>
          {unused.length ? (
            <RecordTable
              items={unused}
              fields={[
                {
                  id: "name",
                  width: "minmax(0, 1fr)",
                  cell: (item) => (
                    <span className="rx-two">
                      <strong>{item.name}</strong>
                      <small>
                        {item.table.schema}.{item.table.name}
                      </small>
                    </span>
                  ),
                },
                {
                  id: "size",
                  width: "90px",
                  cell: (item) => (
                    <span className="rx-right">{bytes(item.size)}</span>
                  ),
                },
              ]}
              keyOf={(item) => `${item.table.key}.${item.name}`}
              to={(item) => objectPath(item.table.key, "Indexes")}
              headless
            />
          ) : (
            <p className="ax-muted rx-pad">Every index has been used.</p>
          )}
        </Panel>
      </div>
    </>
  );
}

export function Access() {
  return (
    <>
      <Header art="users" title="Access" />
      <Panel flush>
        <RecordTable
          items={roles}
          fields={[
            {
              id: "name",
              header: "Role",
              width: "minmax(180px, 1fr)",
              cell: (item) => (
                <span className="rx-two">
                  <strong>{item.name}</strong>
                  <small>{item.login ? "Can sign in" : "Group role"}</small>
                </span>
              ),
            },
            {
              id: "attributes",
              header: "Attributes",
              width: "minmax(180px, 1fr)",
              cell: (item) => item.attributes.join(", ") || "-",
            },
            {
              id: "member",
              header: "Member of",
              width: "minmax(160px, 1fr)",
              cell: (item) => item.member.join(", ") || "-",
            },
            {
              id: "limit",
              header: "Connection limit",
              width: "120px",
              cell: (item) => (item.limit < 0 ? "None" : item.limit),
            },
          ]}
          keyOf={(item) => item.name}
          minWidth={680}
        />
      </Panel>
    </>
  );
}

const extensionRow = (item: (typeof extensions)[number]): ExtensionRow => ({
  name: item.name,
  description: item.description,
  state: item.installed ? "installed" : "available",
  facts: item.installed
    ? [
        ["Version", item.installed],
        ["Database", "app"],
      ]
    : [],
  action: item.installed ? null : (
    <Act
      icon="plus"
      label="Create"
      title={`Create ${item.name} in app?`}
      description="Runs CREATE EXTENSION. Some extensions need a role that may create them, or a library the server loads at start."
    />
  ),
  more:
    item.installed && item.name !== "plpgsql" ? (
      <Act
        icon="trash"
        label="Drop extension"
        title={`Drop ${item.name} from app?`}
        description="Runs DROP EXTENSION. It fails while other objects depend on the extension."
      />
    ) : undefined,
});

export function Extensions() {
  return (
    <>
      <Header art="artifacts" title="Extensions" />
      <ExtensionList
        id="pg"
        items={[...extensions]
          .sort(
            (a, b) =>
              Number(Boolean(b.installed)) - Number(Boolean(a.installed)) ||
              a.name.localeCompare(b.name),
          )
          .map(extensionRow)}
        states={{
          installed: { label: "Installed", tone: "success", icon: "check" },
          available: { label: "Available", tone: "none", icon: "plus" },
        }}
      />
    </>
  );
}

export function Settings() {
  return (
    <>
      <Header art="deployment" title="Settings" />
      <SettingsList id="pg" settings={settings} />
    </>
  );
}
