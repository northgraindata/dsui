/* One table, metric, plan, incident or run, opened from its list. */
import { iconUrl } from "../../../../../packages/plugin-dex/src/logo";
import { Calm } from "../shared/failures";
import { RecordTable } from "../shared/record-table";
import { stamp } from "../shared/time";
import { Act, Header, Panel } from "../shared/ui";
import {
  incidentsPlugin,
  LIST,
  type Project,
  projectPath,
  tablePath,
  tabPath,
  verdictNames,
} from "./data";
import { type Column, metricOf, planDiff, tableOf } from "./detail-data";
import { RunStrip, State, Stats } from "./parts";

const art = (
  <img className="ax-art" src={iconUrl} width={52} height={52} alt="" />
);

function Head({
  project,
  tab,
  title,
  subtitle,
  actions,
}: {
  project: Project;
  tab: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <Header
      art={art}
      title={title}
      subtitle={subtitle}
      crumbs={[
        ["Dex", LIST],
        [project.name, projectPath(project.id)],
        [tab, tabPath(project.id, tab)],
      ]}
      actions={actions}
    />
  );
}

function Missing({ project, tab }: { project: Project; tab: string }) {
  return (
    <Calm
      title="Not found"
      text="Dex has no record of this any more."
      action={{
        label: `Back to ${tab.toLowerCase()}`,
        path: tabPath(project.id, tab),
      }}
    />
  );
}

export function TableDetail({
  project,
  name,
}: {
  project: Project;
  name: string;
}) {
  const table = tableOf(project, name);
  const findings = project.findings.filter((item) => item.identifier === name);
  return (
    <>
      <Head
        project={project}
        tab="Tables"
        title={name}
        subtitle={`${table.type} · ${table.rows} rows (estimate)`}
        actions={
          <Act
            icon="retry"
            label="Profile again"
            title={`Profile ${name} again?`}
            description="Dex reads a sample from the warehouse. It changes nothing."
          />
        }
      />
      <Stats
        items={[
          { label: "Rows (estimate)", value: table.rows },
          { label: "Columns", value: String(table.columns.length) },
          {
            label: "Tests",
            value: table.tested ? "Yes" : "None",
            warn: !table.tested,
          },
          {
            label: "Findings",
            value: String(findings.length),
            warn: findings.length > 0,
          },
        ]}
      />
      <Panel title="Columns" flush>
        <RecordTable<Column>
          items={table.columns}
          keyOf={(column) => column.name}
          minWidth={520}
          fields={[
            {
              id: "n",
              header: "Column",
              width: "minmax(160px, 1fr)",
              cell: (column) => column.name,
            },
            {
              id: "t",
              header: "Type",
              width: "160px",
              cell: (column) => column.type,
            },
            {
              id: "x",
              header: "Tests",
              width: "180px",
              cell: (column) => column.tests,
            },
          ]}
        />
      </Panel>
      {findings.length ? (
        <Panel title="Findings" flush>
          <RecordTable
            items={findings}
            keyOf={(item) => `${item.code}/${item.column}`}
            minWidth={520}
            fields={[
              {
                id: "s",
                header: "Severity",
                width: "100px",
                cell: (item) => item.severity,
              },
              {
                id: "d",
                header: "Finding",
                width: "minmax(240px, 1fr)",
                cell: (item) => (
                  <span className="rx-two">
                    <strong>{item.column ?? item.code}</strong>
                    <small>{item.detail}</small>
                  </span>
                ),
              },
            ]}
          />
        </Panel>
      ) : null}
    </>
  );
}

const changeOf = (line: string) => {
  if (line.startsWith("+")) return "add";
  return line.startsWith("-") ? "remove" : undefined;
};

function Pairs({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="dxp-pairs">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MetricDetail({
  project,
  name,
}: {
  project: Project;
  name: string;
}) {
  const metric = metricOf(project, name);
  if (!metric) return <Missing project={project} tab="Metrics" />;
  return (
    <>
      <Head
        project={project}
        tab="Metrics"
        title={metric.label}
        subtitle={metric.type}
      />
      <Panel title="Definition">
        <Pairs
          rows={[
            ["Name", metric.metric],
            ["Expression", metric.expression],
            ["Built on", metric.model],
            ["Description", metric.description],
          ]}
        />
      </Panel>
      <Panel title="Dimensions" flush>
        <RecordTable
          items={metric.dimensionList}
          keyOf={(item) => item}
          minWidth={320}
          fields={[
            {
              id: "d",
              header: "Dimension",
              width: "1fr",
              cell: (item) => item,
            },
          ]}
        />
      </Panel>
    </>
  );
}

export function PlanDetail({ project, id }: { project: Project; id: string }) {
  const plan = project.plans.find((item) => item.id === id);
  if (!plan) return <Missing project={project} tab="Plans" />;
  return (
    <>
      <Head
        project={project}
        tab="Plans"
        title={plan.intent}
        subtitle={`${plan.state} · created ${stamp(plan.at)}`}
      />
      {planDiff(plan.id).files.map((file) => (
        <Panel key={file.path} title={file.path}>
          <pre className="dxp-diff">
            {file.lines.map((line) => (
              <span key={line} data-change={changeOf(line)}>
                {line}
                {"\n"}
              </span>
            ))}
          </pre>
        </Panel>
      ))}
    </>
  );
}

export function IncidentDetail({
  project,
  id,
}: {
  project: Project;
  id: string;
}) {
  const incident = project.incidents.find((item) => item.id === id);
  if (!incident) return <Missing project={project} tab="Incidents" />;
  return (
    <>
      <Head
        project={project}
        tab="Incidents"
        title={incident.title}
        subtitle={`${incident.closedAt ? "Closed" : "Open"} · opened ${stamp(incident.openedAt)}`}
      />
      <Stats
        items={[
          { label: "Diagnosis", value: verdictNames[incident.verdict] },
          {
            label: "Passes",
            value: `${incident.passes} of 2`,
            note: "Dex closes it after two in a row",
          },
          ...(incidentsPlugin() && incident.ours
            ? [{ label: "In Incidents", value: incident.ours }]
            : []),
        ]}
      />
      <Panel title="What Dex found">
        <p className="dxp-lead">{incident.summary}</p>
        <ul className="dxp-evidence">
          {incident.evidence.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

export function RunDetail({ project, id }: { project: Project; id: string }) {
  const run = project.runs.find((item) => item.id === id);
  if (!run) return <Missing project={project} tab="Runs" />;
  const findings = run.problems ? project.findings : [];
  return (
    <>
      <Head
        project={project}
        tab="Runs"
        title={`Run from ${stamp(run.at)}`}
        subtitle={`${run.trigger} · ${run.commands}`}
      />
      <Stats
        items={[
          { label: "Result", value: run.status },
          { label: "Duration", value: run.seconds ? `${run.seconds}s` : "-" },
          {
            label: "Problems",
            value: String(run.problems),
            warn: run.problems > 0,
          },
        ]}
      />
      <Panel title="State">
        <State status={run.status} />
        <RunStrip runs={project.runs} label={project.name} />
      </Panel>
      {findings.length ? (
        <Panel title="Findings" flush>
          <RecordTable
            items={findings}
            keyOf={(item) => `${item.code}/${item.identifier}/${item.column}`}
            minWidth={560}
            fields={[
              {
                id: "s",
                header: "Severity",
                width: "100px",
                cell: (item) => item.severity,
              },
              {
                id: "d",
                header: "Finding",
                width: "minmax(240px, 1fr)",
                cell: (item) => (
                  <span className="rx-two">
                    <strong>
                      {item.identifier}
                      {item.column ? `.${item.column}` : ""}
                    </strong>
                    <small>{item.detail}</small>
                  </span>
                ),
              },
              {
                id: "t",
                header: "Table",
                width: "130px",
                cell: (item) => (
                  <a href={tablePath(project.id, item.identifier)}>Open</a>
                ),
              },
            ]}
          />
        </Panel>
      ) : null}
    </>
  );
}
