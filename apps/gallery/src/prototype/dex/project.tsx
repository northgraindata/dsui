/* One project: how it is, what changed, and what Dex proposes. */

import { Button } from "@northgraindata/dsui-ui";
import { type ReactNode, useState } from "react";
import { iconUrl } from "../../../../../packages/plugin-dex/src/logo";
import { Technology } from "../shared/brands/connectors";
import { Calm } from "../shared/failures";
import { RecordTable } from "../shared/record-table";
import { stamp } from "../shared/time";
import { Act, Header, Panel, Tabs } from "../shared/ui";
import {
  type Axis,
  coverage,
  type Finding,
  type Incident,
  incidentPath,
  incidentsPlugin,
  LIST,
  metricPath,
  openIncidents,
  type Project,
  planPath,
  runPath,
  tablePath,
  verdictNames,
} from "./data";
import { RunStrip, State, Stats } from "./parts";

const TABS = [
  "Overview",
  "Runs",
  "Incidents",
  "Coverage",
  "Tables",
  "Metrics",
  "Plans",
  "Cost",
];

const AXES: [Axis, string][] = [
  ["schema", "Schema"],
  ["volume", "Volume"],
  ["grain", "Grain"],
  ["semantic", "Semantics"],
];

const severity = (finding: Finding) => (
  <span
    className="dxp-state"
    data-state={finding.severity === "low" ? "none" : "failed"}
  >
    {finding.severity}
  </span>
);

function Findings({ project }: { project: Project }) {
  if (!project.findings.length)
    return (
      <Calm
        title="Nothing to fix"
        text="Every check that ran found no problems."
        action={{ label: "Back to projects", path: LIST }}
      />
    );
  return (
    <Panel title={`Findings (${project.findings.length})`} flush>
      <RecordTable<Finding>
        items={project.findings}
        keyOf={(finding) =>
          `${finding.code}/${finding.identifier}/${finding.column}`
        }
        minWidth={680}
        fields={[
          { id: "sev", header: "Severity", width: "100px", cell: severity },
          {
            id: "what",
            header: "Finding",
            width: "minmax(260px, 1fr)",
            cell: (finding) => (
              <span className="rx-two">
                <strong>
                  {finding.identifier}
                  {finding.column ? `.${finding.column}` : ""}
                </strong>
                <small>{finding.detail}</small>
              </span>
            ),
          },
          {
            id: "kind",
            header: "Check",
            width: "170px",
            cell: (finding) => `${finding.source} · ${finding.axis}`,
          },
        ]}
      />
    </Panel>
  );
}

function Overview({ project }: { project: Project }) {
  const open = openIncidents(project).length;
  return (
    <>
      <Stats
        items={[
          {
            label: "Tested models",
            value: `${coverage(project)}%`,
            note: `${project.tested} of ${project.models}`,
          },
          {
            label: "Open incidents",
            value: String(open),
            warn: open > 0,
          },
          {
            label: "Drifted",
            value: String(
              Object.values(project.drift).reduce((a, b) => a + b, 0),
            ),
            note: "since the last snapshot",
            warn: Object.values(project.drift).some(Boolean),
          },
          {
            label: "Connector",
            value: <Technology name={project.connector} size={26} />,
          },
        ]}
      />
      <Panel title="Drift since the last snapshot" flush>
        <RecordTable<[Axis, string]>
          items={AXES}
          keyOf={([axis]) => axis}
          minWidth={520}
          fields={[
            {
              id: "axis",
              header: "Axis",
              width: "140px",
              cell: ([, label]) => label,
            },
            {
              id: "what",
              header: "What changed",
              width: "minmax(240px, 1fr)",
              cell: ([axis]) => {
                const change = project.findings.find(
                  (item) => item.source === "drift" && item.axis === axis,
                );
                return change ? (
                  <span className="rx-two">
                    <strong>
                      {change.identifier}
                      {change.column ? `.${change.column}` : ""}
                    </strong>
                    <small>{change.detail}</small>
                  </span>
                ) : (
                  "-"
                );
              },
            },
            {
              id: "state",
              header: "State",
              width: "160px",
              cell: ([axis]) => (
                <span
                  className="dxp-state"
                  data-state={project.drift[axis] ? "failed" : "success"}
                >
                  {project.drift[axis]
                    ? `${project.drift[axis]} changed`
                    : "Unchanged"}
                </span>
              ),
            },
          ]}
        />
      </Panel>
      <Findings project={project} />
    </>
  );
}

function Runs({ project }: { project: Project }) {
  return (
    <Panel title="Run history" flush>
      <div className="dxp-pad">
        <RunStrip runs={project.runs} label={project.name} />
      </div>
      <RecordTable
        items={project.runs}
        keyOf={(run) => run.id}
        to={(run) => runPath(project.id, run.id)}
        minWidth={620}
        fields={[
          {
            id: "at",
            header: "Run",
            width: "minmax(150px, 1fr)",
            cell: (run) => stamp(run.at),
          },
          {
            id: "status",
            header: "Status",
            width: "150px",
            cell: (run) => <State status={run.status} />,
          },
          {
            id: "trigger",
            header: "Trigger",
            width: "110px",
            cell: (run) => run.trigger,
          },
          {
            id: "commands",
            header: "Commands",
            width: "minmax(160px, 0.8fr)",
            cell: (run) => run.commands,
          },
          {
            id: "time",
            header: "Duration",
            width: "90px",
            cell: (run) => (run.seconds ? `${run.seconds}s` : "-"),
          },
        ]}
      />
    </Panel>
  );
}

function Incidents({ project }: { project: Project }) {
  if (!project.incidents.length)
    return (
      <Calm
        title="No incidents"
        text="Dex opens one when a check fails and closes it after two passes in a row."
        action={{ label: "Back to projects", path: LIST }}
      />
    );
  return (
    <Panel title="Incidents" flush>
      <RecordTable
        items={project.incidents}
        keyOf={(incident) => incident.id}
        to={(incident) => incidentPath(project.id, incident.id)}
        minWidth={720}
        fields={[
          {
            id: "what",
            header: "Incident",
            width: "minmax(260px, 1fr)",
            cell: (incident) => (
              <span className="rx-two">
                <strong>{incident.title}</strong>
                <small>{incident.summary}</small>
              </span>
            ),
          },
          {
            id: "state",
            header: "State",
            width: "170px",
            cell: (incident) =>
              incident.closedAt ? (
                <span className="dxp-state" data-state="success">
                  Closed
                </span>
              ) : (
                <span className="dxp-state" data-state="failed">
                  Open
                  {incident.passes ? ` · ${incident.passes} of 2 passes` : ""}
                </span>
              ),
          },
          ...(incidentsPlugin()
            ? [
                {
                  id: "ours",
                  header: "In Incidents",
                  width: "120px",
                  cell: (incident: Incident) => incident.ours ?? "-",
                },
              ]
            : []),
          {
            id: "verdict",
            header: "Diagnosis",
            width: "190px",
            cell: (incident) => verdictNames[incident.verdict],
          },
          {
            id: "opened",
            header: "Opened",
            width: "140px",
            cell: (incident) => stamp(incident.openedAt),
          },
        ]}
      />
    </Panel>
  );
}

function Coverage({ project }: { project: Project }) {
  if (!project.untested.length)
    return (
      <Calm
        title="Every model has tests"
        text="Dex found no model without one."
        action={{ label: "Back to projects", path: LIST }}
      />
    );
  return (
    <Panel
      title={`Models without tests (${project.untested.length})`}
      aside={
        <Act
          icon="edit"
          label="Plan tests"
          title="Plan tests for these models?"
          description="Dex writes a transform plan with starter tests. Nothing is applied until you approve it."
        />
      }
      flush
    >
      <RecordTable
        items={project.untested}
        keyOf={(item) => item.model}
        to={(item) => tablePath(project.id, item.model)}
        minWidth={460}
        fields={[
          {
            id: "model",
            header: "Model",
            width: "minmax(180px, 1fr)",
            cell: (item) => item.model,
          },
          {
            id: "rows",
            header: "Rows (estimate)",
            width: "140px",
            cell: (item) => item.rows,
          },
          {
            id: "columns",
            header: "Columns",
            width: "100px",
            cell: (item) => item.columns,
          },
        ]}
      />
    </Panel>
  );
}

function Simple({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: ReactNode;
}) {
  return children ? (
    <Panel title={title} flush>
      {children}
    </Panel>
  ) : (
    <Panel>
      <p className="dxp-empty">{empty}</p>
    </Panel>
  );
}

function Extras({ project, tab }: { project: Project; tab: string }) {
  return (
    <>
      {tab === "Tables" && (
        <Simple title="Tables" empty="Run a check to see the inventory.">
          {project.tables.length ? (
            <RecordTable
              items={project.tables}
              keyOf={(item) => item.object}
              to={(item) => tablePath(project.id, item.object)}
              minWidth={480}
              fields={[
                {
                  id: "o",
                  header: "Object",
                  width: "minmax(180px, 1fr)",
                  cell: (item) => item.object,
                },
                {
                  id: "t",
                  header: "Type",
                  width: "100px",
                  cell: (item) => item.type,
                },
                {
                  id: "r",
                  header: "Rows (estimate)",
                  width: "140px",
                  cell: (item) => item.rows,
                },
                {
                  id: "c",
                  header: "Columns",
                  width: "100px",
                  cell: (item) => item.columns,
                },
              ]}
            />
          ) : null}
        </Simple>
      )}
      {tab === "Metrics" && (
        <Simple
          title="Metrics"
          empty="This project declares no semantic metrics."
        >
          {project.metrics.length ? (
            <RecordTable
              items={project.metrics}
              keyOf={(item) => item.metric}
              to={(item) => metricPath(project.id, item.metric)}
              minWidth={560}
              fields={[
                {
                  id: "m",
                  header: "Metric",
                  width: "minmax(160px, 1fr)",
                  cell: (item) => item.label,
                },
                {
                  id: "t",
                  header: "Type",
                  width: "100px",
                  cell: (item) => item.type,
                },
                {
                  id: "d",
                  header: "Dimensions",
                  width: "minmax(200px, 1.2fr)",
                  cell: (item) => item.dimensions,
                },
              ]}
            />
          ) : null}
        </Simple>
      )}
    </>
  );
}

function MoreExtras({ project, tab }: { project: Project; tab: string }) {
  return (
    <>
      {tab === "Plans" && (
        <Simple
          title="Transform plans"
          empty="No plans yet. Dex writes one when it proposes a change."
        >
          {project.plans.length ? (
            <RecordTable
              items={project.plans}
              keyOf={(item) => item.id}
              to={(item) => planPath(project.id, item.id)}
              minWidth={560}
              fields={[
                {
                  id: "i",
                  header: "Intent",
                  width: "minmax(220px, 1fr)",
                  cell: (item) => item.intent,
                },
                {
                  id: "f",
                  header: "Files",
                  width: "80px",
                  cell: (item) => item.files,
                },
                {
                  id: "a",
                  header: "Created",
                  width: "140px",
                  cell: (item) => stamp(item.at),
                },
                {
                  id: "s",
                  header: "State",
                  width: "110px",
                  cell: (item) => item.state,
                },
              ]}
            />
          ) : null}
        </Simple>
      )}
      {tab === "Cost" && (
        <Simple title="Warehouse cost" empty="Nothing spent yet.">
          <RecordTable
            items={project.spend}
            keyOf={(item) => item.command}
            minWidth={460}
            fields={[
              {
                id: "c",
                header: "Command",
                width: "minmax(180px, 1fr)",
                cell: (item) => item.command,
              },
              {
                id: "r",
                header: "Runs",
                width: "80px",
                cell: (item) => item.runs,
              },
              {
                id: "a",
                header: "Billed",
                width: "220px",
                cell: (item) => item.amount,
              },
            ]}
          />
        </Simple>
      )}
    </>
  );
}

export function ProjectView({ project }: { project: Project }) {
  const asked = new URLSearchParams(location.search).get("tab");
  const [tab, setTab] = useState(
    asked && TABS.includes(asked) ? asked : "Overview",
  );
  return (
    <>
      <Header
        art={
          <img className="ax-art" src={iconUrl} width={52} height={52} alt="" />
        }
        title={project.name}
        subtitle={project.path}
        crumbs={[["Dex", LIST]]}
        meta={
          <>
            <State status={project.status} />
            <span>
              {project.nextRunAt
                ? `Next run ${stamp(project.nextRunAt)}`
                : "No scheduled runs"}
            </span>
          </>
        }
        actions={
          <>
            <Button variant="secondary">Choose commands</Button>
            <Act
              icon="trash"
              label="Remove"
              title={`Remove ${project.name}?`}
              description="DSUI stops checking it and forgets its runs. The folder and the warehouse stay as they are."
            />
            <Act
              icon="play"
              label="Run now"
              title={`Check ${project.name}?`}
              description="Runs verify, check and reconcile. Dex only reads the warehouse."
              variant="default"
            />
          </>
        }
      />
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {tab === "Overview" && <Overview project={project} />}
      {tab === "Runs" && <Runs project={project} />}
      {tab === "Incidents" && <Incidents project={project} />}
      {tab === "Coverage" && <Coverage project={project} />}
      <Extras project={project} tab={tab} />
      <MoreExtras project={project} tab={tab} />
    </>
  );
}
