import { z } from "zod";
import {
  type ProjectOverview,
  runDetailSchema,
  runSummarySchema,
} from "../contract";
import { iconUrl } from "../logo";
import { RemoveProject } from "./add-project";
import { type Client, useResource } from "./client";
import { commandSummary } from "./command-picker";
import { DataTable, Diagram } from "./data";
import { Findings } from "./findings";
import { duration, State, Steps, statusLabel, toneOf, when } from "./format";
import { ui } from "./host-ui";
import { CostTab, CoverageTab, IncidentsTab, Overview } from "./insights";
import { JsonOutput } from "./json-output";
import { React } from "./react";
import { RunButton } from "./run-button";
import { Schedules } from "./schedules";

const runResponseSchema = z.object({ run: runDetailSchema.nullable() });
const historySchema = z.array(runSummarySchema);
const TABS = [
  ["overview", "Overview"],
  ["runs", "Runs"],
  ["incidents", "Incidents"],
  ["inventory", "Tables"],
  ["semantic", "Metrics"],
  ["coverage", "Coverage"],
  ["diagram", "Diagram"],
  ["plans", "Plans"],
  ["cost", "Cost"],
] as const;
type Tab = (typeof TABS)[number][0];
const FILTERS = [
  { value: "all", label: "All" },
  { value: "manual", label: "Manual" },
  { value: "scheduled", label: "Scheduled" },
] as const;

function History({
  client,
  projectId,
  selected,
  open,
}: {
  client: Client;
  projectId: string;
  selected?: string;
  open: (runId: string) => void;
}) {
  const { Button, Panel, RecordRows, Segments, Strip } = ui;
  const { data, error, reload } = useResource(
    client,
    "runs",
    { projectId, limit: 100 },
    historySchema,
  );
  const [filter, setFilter] = React.useState<"all" | "manual" | "scheduled">(
    "all",
  );
  const rows = data?.filter(
    (run) => filter === "all" || run.trigger === filter,
  );
  return (
    <Panel
      title="Run history"
      flush={!!rows?.length}
      aside={
        <Segments
          label="Filter by trigger"
          value={filter}
          options={FILTERS}
          onChange={setFilter}
        />
      }
    >
      {error && (
        <p role="alert" className="dx-error">
          {error}{" "}
          <Button size="small" variant="secondary" onClick={reload}>
            Retry
          </Button>
        </p>
      )}
      {!data && !error && <p role="status">Loading runs…</p>}
      {!!data?.length && (
        <div className="dx-pad dx-flat">
          <Strip
            fill
            summary={`The last ${Math.min(data.length, 40)} runs, oldest first`}
            marks={[...data]
              .slice(0, 40)
              .reverse()
              .map((run) => ({
                id: run.id,
                tone: toneOf(run.status),
                tip: `${statusLabel(run)} · ${when(run.startedAt ?? run.createdAt)}`,
              }))}
          />
        </div>
      )}
      {rows?.length === 0 && (
        <p className="dx-muted">
          {data?.length ? "No matching runs." : "No runs yet."}
        </p>
      )}
      {!!rows?.length && (
        <RecordRows
          items={rows}
          keyOf={(run) => run.id}
          labelOf={(run) => `Run from ${when(run.startedAt ?? run.createdAt)}`}
          onOpen={(run) => open(run.id)}
          minWidth={560}
          columns={[
            {
              id: "run",
              header: "Run",
              width: "minmax(150px, 1.2fr)",
              cell: (run) => (
                <>
                  {when(run.startedAt ?? run.createdAt)}
                  {run.id === selected && (
                    <span className="dx-sub">Shown below</span>
                  )}
                </>
              ),
            },
            {
              id: "status",
              header: "Status",
              width: "minmax(120px, 0.8fr)",
              cell: (run) => <State run={run} />,
            },
            {
              id: "trigger",
              header: "Trigger",
              width: "minmax(100px, 0.8fr)",
              cell: (run) => (
                <>
                  {run.trigger === "manual" ? "Manual" : "Scheduled"}
                  {run.scheduledFor && (
                    <span className="dx-sub">Due {when(run.scheduledFor)}</span>
                  )}
                </>
              ),
            },
            {
              id: "duration",
              header: "Duration",
              width: "90px",
              cell: (run) => duration(run),
            },
          ]}
        />
      )}
    </Panel>
  );
}

function RunDetails({
  client,
  projectId,
  selected,
  back,
}: {
  client: Client;
  projectId: string;
  selected?: string;
  back: () => void;
}) {
  const { Button, Panel, Segments } = ui;
  const detail = useResource(
    client,
    "run",
    {
      projectId,
      limit: 500,
      ...(selected ? { runId: selected } : {}),
    },
    runResponseSchema,
  );
  const [view, setView] = React.useState<"result" | "json">("result");
  const run = detail.data?.run;
  return (
    <>
      <Panel
        title={selected ? "Run details" : "Latest run"}
        aside={
          selected ? (
            <Button size="small" variant="ghost" onClick={back}>
              Back to latest
            </Button>
          ) : undefined
        }
      >
        {detail.error && (
          <p role="alert" className="dx-error">
            {detail.error}{" "}
            <Button size="small" variant="secondary" onClick={detail.reload}>
              Retry
            </Button>
          </p>
        )}
        {!detail.data && !detail.error && <p role="status">Loading run…</p>}
        {detail.data && !run && (
          <p className="dx-muted">
            {selected
              ? "This run is no longer available."
              : "Run a check to see the result here."}
          </p>
        )}
        {run && (
          <div className="dx-pad dx-flat">
            <div className="dx-meta">
              <State run={run} />
              <span>
                {when(run.startedAt ?? run.createdAt)} ·{" "}
                {run.trigger === "manual" ? "Manual" : "Scheduled"}
              </span>
              {run.commands && <span>{commandSummary(run.commands)}</span>}
            </div>
            {run.message && <p>{run.message}</p>}
            <Segments
              label="Run detail view"
              value={view}
              options={[
                { value: "result", label: "Result" },
                { value: "json", label: "JSON" },
              ]}
              onChange={setView}
            />
          </div>
        )}
      </Panel>
      {run &&
        (view === "result" ? (
          <>
            <Panel title="Steps" flush>
              <Steps steps={run.steps} />
            </Panel>
            <Findings key={run.id} run={run} />
          </>
        ) : (
          <Panel title="JSON">
            <JsonOutput key={run.id} client={client} run={run} />
          </Panel>
        ))}
    </>
  );
}

function causeOf(result: NonNullable<ProjectOverview["lastResult"]>) {
  const { problem, failedStep, run } = result;
  if (problem) {
    const where = [problem.identifier ?? problem.axis, problem.column]
      .filter(Boolean)
      .join(".");
    return `${where} · ${problem.detail}`;
  }
  if (failedStep)
    return failedStep.message
      ? `${failedStep.label} · ${failedStep.message}`
      : failedStep.label;
  return run.message || statusLabel(run);
}

export function Project({
  client,
  project,
  changed,
}: {
  client: Client;
  project: ProjectOverview;
  changed: () => void;
}) {
  const { Failures, PageHeading, TabList } = ui;
  const [tab, setTab] = React.useState<Tab>("overview");
  const [selected, setSelected] = React.useState<string>();
  const [requested, setRequested] = React.useState<{
    id: string;
    previousId: string | undefined;
  }>();
  const { id: projectId, lastRun } = project;
  const failing =
    project.lastResult &&
    (project.lastResult.run.status === "issues" ||
      project.lastResult.run.status === "incomplete")
      ? project.lastResult
      : null;
  const pending = requested && requested.previousId === lastRun?.id;
  const shown = selected ?? (pending ? requested.id : undefined);
  // Once overview advances, the latest-run resource can follow future runs.
  React.useEffect(() => {
    if (!pending && requested) setRequested(undefined);
  }, [pending, requested]);

  return (
    <>
      <PageHeading
        art={iconUrl}
        title={project.name}
        crumbs={[{ label: "Dex", onOpen: () => client.navigate?.("projects") }]}
        subtitle={
          <>
            <State run={lastRun} />
            {" · "}
            {project.nextRunAt
              ? `Next scheduled run ${when(project.nextRunAt)}`
              : "No scheduled runs"}
          </>
        }
        actions={
          <>
            {project.removable && (
              <RemoveProject
                client={client}
                projectId={projectId}
                name={project.name}
                removed={() => {
                  changed();
                  client.navigate?.("projects");
                }}
              />
            )}
            <RunButton
              client={client}
              projectId={projectId}
              latest={lastRun}
              started={(runId) => {
                setSelected(undefined);
                setRequested({ id: runId, previousId: lastRun?.id });
                setTab("runs");
                changed();
              }}
            />
          </>
        }
      />
      {failing && (
        <Failures
          title="The last check found problems"
          items={[
            {
              id: failing.run.id,
              title: project.name,
              cause: causeOf(failing),
              detail: `${statusLabel(failing.run)} · ${when(failing.run.finishedAt ?? failing.run.createdAt)}`,
            },
          ]}
        />
      )}
      <TabList
        items={TABS.map(([, label]) => ({ label }))}
        selected={TABS.findIndex(([id]) => id === tab)}
        onSelect={(index) => {
          const next = TABS[index];
          if (next) setTab(next[0]);
        }}
      />
      {tab === "overview" && <Overview client={client} project={project} />}
      {tab === "incidents" && (
        <IncidentsTab client={client} projectId={projectId} />
      )}
      {tab === "coverage" && (
        <CoverageTab client={client} projectId={projectId} />
      )}
      {tab === "cost" && <CostTab client={client} projectId={projectId} />}
      {tab === "runs" && (
        <div className="dx-layout">
          <div>
            <History
              client={client}
              projectId={projectId}
              selected={shown ?? lastRun?.id}
              open={setSelected}
            />
            <RunDetails
              client={client}
              projectId={projectId}
              selected={shown}
              back={() => {
                setSelected(undefined);
                setRequested(undefined);
              }}
            />
          </div>
          <div>
            <Schedules
              client={client}
              projectId={projectId}
              changed={changed}
            />
          </div>
        </div>
      )}
      {(tab === "inventory" || tab === "semantic" || tab === "plans") && (
        <DataTable
          key={tab}
          client={client}
          projectId={projectId}
          view={tab}
          open={(object) =>
            client.navigate?.(
              `projects/${projectId}/${tab === "semantic" ? "metrics" : "tables"}/${encodeURIComponent(object)}`,
            )
          }
        />
      )}
      {tab === "diagram" && <Diagram client={client} projectId={projectId} />}
    </>
  );
}
