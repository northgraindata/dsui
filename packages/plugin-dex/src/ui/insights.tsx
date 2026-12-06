import { z } from "zod";
import {
  driftAxesSchema,
  incidentSchema,
  type ProjectOverview,
  runDetailSchema,
  spendSchema,
  tableDetailSchema,
} from "../contract";
import { iconUrl } from "../logo";
import { type Client, useResource } from "./client";
import { connectorLogo } from "./connectors";
import { Findings } from "./findings";
import { when } from "./format";
import { ui } from "./host-ui";
// biome-ignore lint/correctness/noUnusedImports: the classic JSX runtime reads React from scope
import { React } from "./react";

const AXIS_NAMES = {
  schema: "Schema",
  volume: "Volume",
  grain: "Grain",
  semantic: "Semantics",
} as const;

/** The warehouse's logo with its name on hover; the name where there is none. */
export function ConnectorMark({ name }: { name: string | null }) {
  const { Tooltip } = ui;
  if (!name) return <span className="dx-muted">-</span>;
  const logo = connectorLogo(name);
  if (!logo) return <span>{name}</span>;
  return (
    <Tooltip label={name}>
      <img className="dx-logo" src={logo} alt={name} width={26} height={26} />
    </Tooltip>
  );
}

const latestSchema = z.object({ run: runDetailSchema.nullable() });

export function Overview({
  client,
  project,
}: {
  client: Client;
  project: ProjectOverview;
}) {
  const { Panel, RecordRows, Stats } = ui;
  const drift = useResource(
    client,
    "drift",
    { projectId: project.id },
    driftAxesSchema,
  );
  const incidents = useResource(
    client,
    "incidents",
    { projectId: project.id },
    z.array(incidentSchema),
  );
  const latest = useResource(
    client,
    "run",
    { projectId: project.id, limit: 500 },
    latestSchema,
  );
  const changed = drift.data?.axes.reduce((sum, axis) => sum + axis.count, 0);
  const open = incidents.data?.filter((item) => !item.closedAt).length;
  return (
    <>
      <Stats
        items={[
          {
            label: "Open incidents",
            value: open === undefined ? "…" : String(open),
          },
          {
            label: "Drifted",
            value: changed === undefined ? "…" : String(changed),
            note: "since the last snapshot",
          },
          {
            label: "Connector",
            value: <ConnectorMark name={project.connector} />,
          },
        ]}
      />
      <Panel
        title="Drift since the last snapshot"
        flush={!!drift.data?.checked}
      >
        {drift.data?.checked ? (
          <RecordRows
            items={drift.data.axes}
            keyOf={(item) => item.axis}
            minWidth={460}
            columns={[
              {
                id: "axis",
                header: "Axis",
                width: "130px",
                cell: (item) => AXIS_NAMES[item.axis],
              },
              {
                id: "what",
                header: "What changed",
                width: "minmax(220px, 1fr)",
                cell: (item) =>
                  item.first ? (
                    <>
                      {item.first.identifier ?? "Project"}
                      {item.first.column ? `.${item.first.column}` : ""}
                      <span className="dx-sub">{item.first.detail}</span>
                      {item.count > 1 && (
                        <span className="dx-sub">
                          and {item.count - 1} more
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="dx-muted">Unchanged</span>
                  ),
              },
            ]}
          />
        ) : (
          <p className="dx-muted">
            Drift is compared with a snapshot. Take one with `dex maintain
            snapshot` in the project, then run a check.
          </p>
        )}
      </Panel>
      {latest.data?.run && (
        <Findings key={latest.data.run.id} run={latest.data.run} />
      )}
    </>
  );
}

export function IncidentsTab({
  client,
  projectId,
}: {
  client: Client;
  projectId: string;
}) {
  const { Calm, Panel, RecordRows } = ui;
  const { data, error } = useResource(
    client,
    "incidents",
    { projectId },
    z.array(incidentSchema),
  );
  if (error)
    return (
      <p role="alert" className="dx-error">
        {error}
      </p>
    );
  if (!data) return <p role="status">Loading incidents…</p>;
  if (data.length === 0)
    return (
      <Calm
        title="No incidents"
        text="One opens with the first failing check and closes with the first check that passes again."
      />
    );
  return (
    <Panel title="Incidents" flush>
      <RecordRows
        items={data}
        keyOf={(item) => item.id}
        minWidth={560}
        columns={[
          {
            id: "what",
            header: "Incident",
            width: "minmax(220px, 1fr)",
            cell: (item) => (
              <>
                {item.summary || "Failing checks"}
                <span className="dx-sub">
                  {item.checks} failing {item.checks === 1 ? "check" : "checks"}
                  {item.problems ? ` · up to ${item.problems} problems` : ""}
                </span>
              </>
            ),
          },
          {
            id: "state",
            header: "State",
            width: "110px",
            cell: (item) => (
              <span
                className="dx-state"
                data-tone={item.closedAt ? "healthy" : "unavailable"}
              >
                {item.closedAt ? "Closed" : "Open"}
              </span>
            ),
          },
          {
            id: "opened",
            header: "Opened",
            width: "170px",
            cell: (item) => when(item.openedAt),
          },
          {
            id: "closed",
            header: "Closed",
            width: "170px",
            cell: (item) => when(item.closedAt),
          },
        ]}
      />
    </Panel>
  );
}

const SECOND = 1;
const spent = (row: z.output<typeof spendSchema>[number]) => {
  const parts: string[] = [];
  if (row.billedBytes) parts.push(`${(row.billedBytes / 1e9).toFixed(2)} GB`);
  if (row.billedSeconds) parts.push(`${row.billedSeconds * SECOND} s`);
  return parts.join(" · ") || "Free";
};

export function CostTab({
  client,
  projectId,
}: {
  client: Client;
  projectId: string;
}) {
  const { Panel, RecordRows } = ui;
  const { data, error } = useResource(
    client,
    "spend",
    { projectId },
    spendSchema,
  );
  return (
    <Panel title="Warehouse cost" flush={!!data?.length}>
      {error && (
        <p role="alert" className="dx-error">
          {error}
        </p>
      )}
      {data?.length === 0 && (
        <p className="dx-muted">
          Nothing spent. Dex records billed warehouse work in its own ledger,
          and a free connector such as DuckDB never adds to it.
        </p>
      )}
      {!data && !error && <p role="status">Loading…</p>}
      {!!data?.length && (
        <RecordRows
          items={data}
          keyOf={(item) => item.command}
          minWidth={420}
          columns={[
            {
              id: "command",
              header: "Command",
              width: "minmax(180px, 1fr)",
              cell: (item) => item.command,
            },
            {
              id: "runs",
              header: "Settled",
              width: "90px",
              cell: (item) => item.settlements,
            },
            {
              id: "billed",
              header: "Billed",
              width: "200px",
              cell: spent,
            },
          ]}
        />
      )}
    </Panel>
  );
}

export function TablePage({
  client,
  projectId,
  identifier,
  project,
}: {
  client: Client;
  projectId: string;
  identifier: string;
  project: ProjectOverview | undefined;
}) {
  const { Calm, PageHeading, Panel, RecordRows, Stats } = ui;
  const detail = useResource(
    client,
    "table",
    { projectId, identifier },
    tableDetailSchema.nullable(),
  );
  const crumbs = [
    { label: "Dex", onOpen: () => client.navigate?.("projects") },
    {
      label: project?.name ?? projectId,
      onOpen: () => client.navigate?.(`projects/${projectId}`),
    },
  ];
  const table = detail.data;
  return (
    <>
      <PageHeading
        art={iconUrl}
        title={identifier}
        crumbs={crumbs}
        subtitle={
          table
            ? [
                table.objectType,
                table.profiledAt && `profiled ${when(table.profiledAt)}`,
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
      />
      {detail.error && (
        <p role="alert" className="dx-error">
          {detail.error}
        </p>
      )}
      {detail.data === null && (
        <Calm
          title="No record of this table"
          text="The last map did not include it. Run a check to map the project again."
          action={{
            label: "Back to project",
            onClick: () => client.navigate?.(`projects/${projectId}`),
          }}
        />
      )}
      {table && (
        <>
          <Stats
            items={[
              {
                label: "Rows (estimate)",
                value:
                  table.rowCount === null
                    ? "-"
                    : table.rowCount.toLocaleString(),
              },
              {
                label: "Grain",
                value: table.grain.length
                  ? table.grain.join(", ")
                  : "None found",
              },
              {
                label: "Personal data columns",
                value: String(table.piiColumns),
              },
            ]}
          />
          <Panel title="Columns" flush>
            <RecordRows
              items={table.columns}
              keyOf={(column) => column.name}
              minWidth={420}
              columns={[
                {
                  id: "name",
                  header: "Column",
                  width: "minmax(160px, 1fr)",
                  cell: (column) => column.name,
                },
                {
                  id: "type",
                  header: "Type",
                  width: "160px",
                  cell: (column) => column.dataType ?? "-",
                },
                {
                  id: "role",
                  header: "Role",
                  width: "110px",
                  cell: (column) => column.role ?? "-",
                },
              ]}
            />
            {table.hiddenColumns > 0 && (
              <p className="dx-muted dx-pad">
                {table.hiddenColumns} more columns are not in the map.
              </p>
            )}
          </Panel>
          {table.notes.length > 0 && (
            <Panel title="Data quality">
              <ul className="dx-notes">
                {table.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}
    </>
  );
}
