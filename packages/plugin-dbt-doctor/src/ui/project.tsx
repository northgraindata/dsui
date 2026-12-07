import { z } from "zod";
import {
  type Diagnostic,
  type ProjectOverview,
  type RuleGroup,
  type ScanDetail,
  scanDetailSchema,
  scanSummarySchema,
} from "../contract";
import { iconUrl } from "../logo";
import { RemoveProject } from "./add-project";
import { type Client, useResource } from "./client";
import {
  ago,
  findingsText,
  isActive,
  plural,
  ScoreBadge,
  ScoreRing,
  scoreTone,
  when,
} from "./format";
import { ui } from "./host-ui";
import { React } from "./react";
import { ScanButton } from "./scan-button";
import { ScheduleControl } from "./schedule";

const TABS = [
  ["findings", "Findings"],
  ["files", "Files"],
  ["history", "History"],
] as const;
type Tab = (typeof TABS)[number][0];

const SEVERITY = [
  { value: "all", label: "All" },
  { value: "error", label: "Errors" },
  { value: "warning", label: "Warnings" },
] as const;
type SeverityFilter = (typeof SEVERITY)[number]["value"];

const detailSchema = scanDetailSchema.nullable();
const historySchema = z.array(scanSummarySchema);

const deltaOf = (scores: readonly number[]) => {
  const [previous, latest] = scores.slice(-2);
  return previous === undefined || latest === undefined
    ? null
    : latest - previous;
};

function Hero({
  scan,
  detail,
  trend,
}: {
  scan: ScanDetail;
  detail: ScanDetail;
  trend: readonly number[];
}) {
  const delta = deltaOf(trend);
  return (
    <section className="dd-hero" data-tone={scoreTone(scan.score)}>
      <ScoreRing scan={scan} />
      <div className="dd-hero-copy">
        <h2>
          {scan.errors + scan.warnings === 0
            ? "Nothing to fix"
            : `${plural(scan.rules.length, "rule")} fired in ${plural(scan.files, "file")}`}
        </h2>
        <p className="dd-muted">
          {findingsText(scan)} · scanned {ago(scan.finishedAt)}
          {detail.project?.dbtVersion
            ? ` · dbt ${detail.project.dbtVersion}`
            : ""}
        </p>
        {delta !== null && delta !== 0 && (
          <span className="dd-delta" data-up={String(delta > 0)}>
            {delta > 0 ? "▲" : "▼"} {Math.abs(delta)} since the scan before
          </span>
        )}
        {detail.coverage && detail.coverage.totalModels > 0 && (
          <div className="dd-bars">
            {(
              [
                ["Documented", detail.coverage.documentedPercent],
                ["Tested", detail.coverage.testedPercent],
              ] as const
            ).map(([label, percent]) => (
              <div
                className="dd-bar"
                key={label}
                data-tone={scoreTone(percent)}
              >
                <span>
                  {label}
                  <strong>{Math.round(percent)}%</strong>
                </span>
                <div>
                  <i style={{ width: `${Math.min(100, percent)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

type Selection = { rule?: string; file?: string };

function Occurrences({
  detail,
  selection,
  clear,
}: {
  detail: ScanDetail;
  selection: Selection;
  clear: () => void;
}) {
  const { Button, Panel, RecordRows } = ui;
  const rule: RuleGroup | undefined = detail.rules.find(
    (item) => item.id === selection.rule,
  );
  const items = detail.diagnostics.filter(
    (item: Diagnostic) =>
      (!selection.rule || `${item.plugin}/${item.rule}` === selection.rule) &&
      (!selection.file || item.filePath === selection.file),
  );
  return (
    <Panel
      title={rule ? rule.rule : (selection.file ?? "Findings")}
      flush
      aside={
        <Button size="small" variant="secondary" onClick={clear}>
          Close
        </Button>
      }
    >
      {rule && (
        <div className="dd-help">
          <strong>{rule.message}</strong>
          {rule.help && <p>{rule.help}</p>}
          {rule.url && (
            <a href={rule.url} target="_blank" rel="noopener noreferrer">
              Read about this rule ↗
            </a>
          )}
        </div>
      )}
      <RecordRows
        items={items}
        keyOf={(item) =>
          `${item.filePath}:${item.line}:${item.column}:${item.rule}`
        }
        minWidth={520}
        columns={[
          {
            id: "where",
            header: "Where",
            width: "minmax(220px, 1.2fr)",
            cell: (item) => (
              <span className="dd-where">
                {item.filePath}:{item.line}
              </span>
            ),
          },
          {
            id: "what",
            header: "Finding",
            width: "minmax(220px, 1.6fr)",
            cell: (item) => (
              <>
                {item.message}
                {!selection.rule && <span className="dd-sub">{item.rule}</span>}
              </>
            ),
          },
        ]}
      />
      {detail.truncated > 0 && (
        <p className="dd-muted dd-pad">
          {plural(detail.truncated, "more finding")} are not listed here.
        </p>
      )}
    </Panel>
  );
}

function Findings({ detail }: { detail: ScanDetail }) {
  const { Panel, RecordRows, Segments } = ui;
  const [severity, setSeverity] = React.useState<SeverityFilter>("all");
  const [category, setCategory] = React.useState("all");
  const [selection, setSelection] = React.useState<Selection>({});
  const categories = [...new Set(detail.rules.map((rule) => rule.category))];
  const rules = detail.rules.filter(
    (rule) =>
      (severity === "all" || rule.severity === severity) &&
      (category === "all" || rule.category === category),
  );
  if (detail.rules.length === 0)
    return (
      <Panel title="Findings">
        <p className="dd-empty">
          Every rule passed. Keep the score by scanning after each change.
        </p>
      </Panel>
    );
  return (
    <>
      <Panel
        title={`Rules (${rules.length})`}
        flush
        aside={
          <Segments
            label="Filter by severity"
            value={severity}
            options={SEVERITY}
            onChange={setSeverity}
          />
        }
      >
        {categories.length > 1 && (
          <div className="dd-pad">
            <Segments
              label="Filter by category"
              value={category}
              options={[
                { value: "all", label: "All categories" },
                ...categories.map((item) => ({ value: item, label: item })),
              ]}
              onChange={setCategory}
            />
          </div>
        )}
        <RecordRows
          items={rules}
          keyOf={(rule) => rule.id}
          labelOf={(rule) => rule.rule}
          onOpen={(rule) => setSelection({ rule: rule.id })}
          minWidth={560}
          columns={[
            {
              id: "rule",
              header: "Rule",
              width: "minmax(220px, 1.6fr)",
              cell: (rule) => (
                <>
                  {rule.rule}
                  <span className="dd-sub">{rule.message}</span>
                </>
              ),
            },
            {
              id: "category",
              header: "Category",
              width: "130px",
              cell: (rule) => rule.category,
            },
            {
              id: "severity",
              header: "Severity",
              width: "110px",
              cell: (rule) => (
                <span
                  className="dd-state"
                  data-tone={
                    rule.severity === "error" ? "unavailable" : "warning"
                  }
                >
                  {rule.severity === "error" ? "Error" : "Warning"}
                </span>
              ),
            },
            {
              id: "count",
              header: "Found",
              width: "90px",
              cell: (rule) => `${rule.count}× in ${plural(rule.files, "file")}`,
            },
          ]}
        />
      </Panel>
      {(selection.rule || selection.file) && (
        <Occurrences
          detail={detail}
          selection={selection}
          clear={() => setSelection({})}
        />
      )}
    </>
  );
}

function Files({ detail }: { detail: ScanDetail }) {
  const { Panel, RecordRows } = ui;
  const [selected, setSelected] = React.useState<string>();
  return (
    <>
      <Panel title={`Files (${detail.filesByCount.length})`} flush>
        {detail.filesByCount.length === 0 ? (
          <p className="dd-empty">No file has a finding.</p>
        ) : (
          <RecordRows
            items={detail.filesByCount}
            keyOf={(file) => file.filePath}
            labelOf={(file) => file.filePath}
            onOpen={(file) => setSelected(file.filePath)}
            minWidth={460}
            columns={[
              {
                id: "file",
                header: "File",
                width: "minmax(260px, 1fr)",
                cell: (file) => (
                  <span className="dd-where">{file.filePath}</span>
                ),
              },
              {
                id: "errors",
                header: "Errors",
                width: "90px",
                cell: (file) => file.errors || "—",
              },
              {
                id: "warnings",
                header: "Warnings",
                width: "100px",
                cell: (file) => file.warnings || "—",
              },
            ]}
          />
        )}
      </Panel>
      {selected && (
        <Occurrences
          detail={detail}
          selection={{ file: selected }}
          clear={() => setSelected(undefined)}
        />
      )}
    </>
  );
}

function History({ client, projectId }: { client: Client; projectId: string }) {
  const { Panel, RecordRows, Strip } = ui;
  const { data, error } = useResource(
    client,
    "scans",
    { projectId, limit: 40 },
    historySchema,
  );
  const done = data?.filter((scan) => scan.status === "done") ?? [];
  return (
    <Panel title="Scan history" flush={!!data?.length}>
      {error && (
        <p role="alert" className="dd-error">
          {error}
        </p>
      )}
      {!data && !error && <p role="status">Loading scans…</p>}
      {data?.length === 0 && <p className="dd-muted">No scans yet.</p>}
      {done.length > 1 && (
        <div className="dd-pad">
          <Strip
            fill
            summary={`The last ${done.length} scores, oldest first`}
            marks={[...done].reverse().map((scan) => ({
              id: scan.id,
              tone: scoreTone(scan.score),
              tip: `${scan.score} · ${when(scan.finishedAt)}`,
            }))}
          />
        </div>
      )}
      {!!data?.length && (
        <RecordRows
          items={data}
          keyOf={(scan) => scan.id}
          minWidth={520}
          columns={[
            {
              id: "when",
              header: "Scanned",
              width: "minmax(160px, 1fr)",
              cell: (scan) => (
                <>
                  {when(scan.finishedAt ?? scan.createdAt)}
                  {scan.status === "failed" && scan.message && (
                    <span className="dd-sub">{scan.message}</span>
                  )}
                </>
              ),
            },
            {
              id: "score",
              header: "Score",
              width: "160px",
              cell: (scan) => <ScoreBadge scan={scan} />,
            },
            {
              id: "found",
              header: "Found",
              width: "minmax(140px, 1fr)",
              cell: (scan) => findingsText(scan),
            },
          ]}
        />
      )}
    </Panel>
  );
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
  const { Calm, Failures, PageHeading, TabList } = ui;
  const [tab, setTab] = React.useState<Tab>("findings");
  const detail = useResource(
    client,
    "scan",
    { projectId: project.id },
    detailSchema,
  );
  const latest = project.lastScan;
  const subtitle = project.unavailable
    ? project.unavailable
    : `${project.source === "dbt" ? `Connected from ${project.serviceName ?? "dbt"} · ` : ""}${latest ? `scanned ${ago(latest.finishedAt ?? latest.createdAt)}` : "Not scanned yet"}`;
  return (
    <>
      <PageHeading
        art={iconUrl}
        title={project.name}
        crumbs={[
          {
            label: "dbt Doctor",
            onOpen: () => client.navigate?.("dbt-doctor"),
          },
        ]}
        subtitle={subtitle}
        actions={
          <>
            {project.removable && (
              <RemoveProject
                client={client}
                projectId={project.id}
                name={project.name}
                removed={() => {
                  changed();
                  client.navigate?.("dbt-doctor");
                }}
              />
            )}
            <ScanButton
              client={client}
              projectId={project.id}
              latest={latest}
              disabled={project.unavailable !== null}
              started={() => {
                changed();
                detail.reload();
              }}
            />
          </>
        }
      />
      {latest?.status === "failed" && (
        <Failures
          title="The last scan did not finish"
          items={[
            {
              id: latest.id,
              title: project.name,
              cause: latest.message || "The scan failed",
              detail: when(latest.finishedAt),
            },
          ]}
        />
      )}
      <ScheduleControl
        client={client}
        projectId={project.id}
        schedule={project.schedule}
        changed={changed}
      />
      {detail.error && (
        <p role="alert" className="dd-error">
          {detail.error}
        </p>
      )}
      {detail.data === null && !isActive(latest) && (
        <Calm
          title="No scan yet"
          text="Scan the project to get a score and a list of what to fix."
        />
      )}
      {detail.data === null && isActive(latest) && (
        <p role="status" className="dd-empty">
          Scanning {project.name}…
        </p>
      )}
      {detail.data && (
        <>
          <Hero scan={detail.data} detail={detail.data} trend={project.trend} />
          <TabList
            items={TABS.map(([, label]) => ({ label }))}
            selected={TABS.findIndex(([id]) => id === tab)}
            onSelect={(index) => {
              const next = TABS[index];
              if (next) setTab(next[0]);
            }}
          />
          {tab === "findings" && <Findings detail={detail.data} />}
          {tab === "files" && <Files detail={detail.data} />}
          {tab === "history" && (
            <History client={client} projectId={project.id} />
          )}
        </>
      )}
      {detail.data === undefined && !detail.error && (
        <p role="status" className="dd-empty">
          Loading…
        </p>
      )}
    </>
  );
}
