/* Overview: what failed, then freshness and where the time goes. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import {
  Calm,
  FAILURES_SHOWN,
  FailingNow,
  type Failure,
} from "../shared/failures";
import { Glyph } from "../shared/glyphs";
import { stamp, stampSeconds } from "../shared/time";
import { Act, go, IconButton, Panel } from "../shared/ui";
import { CiSetup } from "./ci-dialog";
import { mode } from "./mode";
import {
  Header,
  NodeStrip,
  nodePath,
  Pill,
  ResourceMark,
  runPath,
} from "./parts";
import { resourceByKey, resources, testByKey, tests } from "./project";
import { RunDialog } from "./run-dialog";
import {
  causeOf,
  freshness,
  historyOf,
  isActive,
  jobs,
  type Latest,
  latest,
  logOf,
  nodeName,
  resultsOf,
  runs,
} from "./runs";
import { freshnessStates, runStates } from "./states";

const SHOWN = 5;
const many = (count: number, one: string, more: string) =>
  `${count} ${count === 1 ? one : more}`;

const broken = ({ result }: Latest) =>
  result.status === "error" || result.status === "fail";

function failureCard(node: string, found: Latest, rerun: () => void): Failure {
  const test = testByKey.get(node);
  const history = historyOf(node, 12);
  let streak = 0;
  while (history[streak] && broken(history[streak] as Latest)) streak += 1;
  const { run, result } = found;
  const cause = causeOf(result.message);
  return {
    id: node,
    title: nodeName(node),
    streak,
    cause,
    detail: (
      <>
        <em>
          {test
            ? `${test.kind === "singular" ? "singular" : test.kind} test`
            : "model"}
        </em>
        {test ? ` on ${nodeName(test.resource)}` : ""} · run {run.id} ·{" "}
        {stamp(run.started)}
      </>
    ),
    strip: <NodeStrip node={node} />,
    actions: (
      <>
        <IconButton
          icon="external"
          label={`Open ${nodeName(node)}`}
          onClick={() => go(nodePath(node))}
        />
        {mode === "push" ? null : (
          <IconButton
            icon="retry"
            label={`Run ${nodeName(node)} again`}
            onClick={rerun}
          />
        )}
      </>
    ),
    log: [
      ...result.message.split("\n"),
      "",
      ...logOf(run).filter((line) => line.includes(nodeName(node))),
    ],
  };
}

function Failures({ onRun }: { onRun: (selection: string) => void }) {
  // Models first: a broken model explains the tests and tables below it.
  const failed = [...latest.entries()]
    .filter(([, found]) => broken(found))
    .sort(([a], [b]) => Number(testByKey.has(a)) - Number(testByKey.has(b)));
  const values = [...latest.values()];
  const warnings = values.filter(
    ({ result }) => result.status === "warn",
  ).length;
  const skipped = [...latest.entries()].filter(
    ([key, { result }]) =>
      resourceByKey.has(key) && result.status === "skipped",
  ).length;
  const stale = freshness.filter((item) => item.status !== "pass").length;
  const also = [
    skipped && {
      label: many(skipped, "model skipped", "models skipped"),
      path: "/catalog?status=skipped",
    },
    warnings && {
      label: many(warnings, "test warning", "test warnings"),
      path: "/tests?state=warn",
    },
    stale && {
      label: many(
        stale,
        "source past its freshness limit",
        "sources past their freshness limit",
      ),
      path: "/catalog?type=source&status=stale",
    },
  ].filter((item) => !!item);
  if (!(failed.length || also.length))
    return (
      <Calm
        title="Nothing is failing"
        text="Every model built, every test passed and every checked source is fresh, as of each one's latest result."
        action={{ label: "See past runs", path: "/runs" }}
      />
    );
  return (
    <FailingNow
      total={failed.length}
      failures={failed
        .slice(0, FAILURES_SHOWN)
        .map(([node, found]) =>
          failureCard(node, found, () =>
            onRun(`${nodeName(testByKey.get(node)?.resource ?? node)}+`),
          ),
        )}
      all={{
        label: `Show all ${failed.length} failures`,
        path: "/tests?state=fail",
      }}
      also={also}
    />
  );
}

function SourceMark({ source }: { source: string }) {
  const item = resourceByKey.get(source);
  return item ? <ResourceMark item={item} size={22} /> : null;
}

const projectLine = () => {
  if (mode === "cloud")
    return [`Account Acme Analytics`, `${jobs.length} jobs`];
  if (mode === "local") return ["/srv/dbt/acme_analytics", "dbt Core 1.9.1"];
  return [
    `Last push ${runs[0] ? stampSeconds(runs[0].started) : "never"}`,
    "History: 14 days, up to 500 runs",
  ];
};

export function Home() {
  const [dialog, setDialog] = useState<string>();
  const [help, setHelp] = useState(false);
  const finished = runs.find(
    (run) =>
      !isActive(run) && run.status !== "cancelled" && run.command === "build",
  );
  const results = finished ? resultsOf(finished) : [];
  const count = (...states: string[]) =>
    results.filter((item) => states.includes(item.status)).length;
  const summary: [string, number, string][] = [
    ["Succeeded", count("success", "pass"), "success"],
    ["Failed", count("error", "fail"), "failed"],
    ["Warned", count("warn"), "up_for_retry"],
    ["Skipped", count("skipped"), "skipped"],
  ];
  // The slowest models of the newest full build say where the time goes.
  const full = runs.find(
    (run) =>
      run.command === "build" &&
      !run.select &&
      !isActive(run) &&
      run.status !== "cancelled",
  );
  const slowest = full
    ? resultsOf(full)
        .filter((item) => resourceByKey.has(item.node))
        .sort((a, b) => b.seconds - a.seconds)
        .slice(0, SHOWN)
    : [];
  const stale = [...freshness].sort(
    (a, b) => Number(a.status === "pass") - Number(b.status === "pass"),
  );
  return (
    <>
      <Header
        art="home"
        title="Overview"
        meta={
          <>
            {projectLine().map((line) => (
              <span key={line}>{line}</span>
            ))}
            <span>
              {resources.filter((item) => item.type === "model").length} models
              · {tests.length} tests ·{" "}
              {resources.filter((item) => item.type === "source").length}{" "}
              sources
            </span>
          </>
        }
        actions={
          mode === "push" ? (
            <Button variant="secondary" onClick={() => setHelp(true)}>
              <Glyph name="upload" />
              CI setup
            </Button>
          ) : null
        }
      />
      <Failures onRun={setDialog} />
      <div className="ax-split">
        <Panel
          title="Source freshness"
          aside={
            <button
              type="button"
              className="ax-link"
              onClick={() => go("/catalog?type=source")}
            >
              All sources
            </button>
          }
          flush
        >
          {stale.slice(0, SHOWN + 1).map((item) => {
            const [label, tone] = freshnessStates[item.status];
            return (
              <button
                type="button"
                className="ax-row"
                key={item.source}
                onClick={() => go(`/catalog/${item.source}`)}
              >
                <i
                  className="ax-dot"
                  data-state={tone}
                  role="img"
                  aria-label={label}
                />
                <SourceMark source={item.source} />
                <strong>{nodeName(item.source)}</strong>
                <small>
                  loaded {item.loadedAt ? stamp(item.loadedAt) : "never"} ·
                  warns after {item.warnHours} h
                </small>
                <Glyph name="right" size={13} />
              </button>
            );
          })}
          {freshness.length ? (
            <p className="db-checked">
              Checked {stamp(freshness[0]?.checkedAt ?? new Date())}
            </p>
          ) : (
            <p className="ax-empty">
              No freshness check has run. Run dbt source freshness.
            </p>
          )}
        </Panel>
        <div className="ax-stack">
          <Panel
            title="Latest build"
            aside={
              finished ? (
                <button
                  type="button"
                  className="ax-link"
                  onClick={() => go(runPath(finished.id))}
                >
                  Open run
                </button>
              ) : null
            }
          >
            {finished ? (
              <>
                <p className="db-latest">
                  <Pill
                    tone={runStates[finished.status][1]}
                    label={runStates[finished.status][0]}
                  />
                  <small>{stamp(finished.started)}</small>
                </p>
                <div
                  className="db-summary-bar"
                  role="img"
                  aria-label={summary
                    .map(([label, value]) => `${value} ${label.toLowerCase()}`)
                    .join(", ")}
                >
                  {summary.map(([label, value, tone]) =>
                    value ? (
                      <i
                        key={label}
                        data-state={tone}
                        style={{
                          flexGrow: Math.max(value, results.length * 0.02),
                        }}
                      />
                    ) : null,
                  )}
                </div>
                <p className="ax-legend db-legend">
                  {summary.map(([label, value, tone]) => (
                    <span key={label}>
                      <i className="ax-dot" data-state={tone} />
                      {value} {label.toLowerCase()}
                    </span>
                  ))}
                </p>
              </>
            ) : (
              <p className="ax-muted">No build yet.</p>
            )}
          </Panel>
          <Panel title="Slowest in the last full build">
            {slowest.map((item) => (
              <button
                type="button"
                className="db-slow"
                key={item.node}
                onClick={() => go(nodePath(item.node))}
              >
                <span>
                  <code>{nodeName(item.node)}</code>
                  <small>{item.seconds.toFixed(1)}s</small>
                </span>
                <i
                  style={{
                    width: `${(item.seconds / (slowest[0]?.seconds || 1)) * 100}%`,
                  }}
                />
              </button>
            ))}
            {slowest.length ? null : (
              <p className="ax-muted">No full build in the history.</p>
            )}
          </Panel>
        </div>
      </div>
      {mode === "cloud" ? (
        <Panel title="Running now" flush>
          {runs.filter(isActive).map((run) => (
            <div className="db-active" key={run.id}>
              <button
                type="button"
                className="ax-row"
                onClick={() => go(runPath(run.id))}
              >
                <Pill
                  tone={runStates[run.status][1]}
                  label={runStates[run.status][0]}
                />
                <strong>{jobs.find((job) => job.id === run.job)?.name}</strong>
                <small>{run.cause}</small>
              </button>
              <Act
                iconOnly
                icon="stop"
                label="Cancel run"
                title={`Cancel run ${run.id}?`}
                description="dbt Cloud stops the run. Models already built stay."
              />
            </div>
          ))}
          {runs.some(isActive) ? null : (
            <p className="ax-empty">No run is in progress.</p>
          )}
        </Panel>
      ) : null}
      {dialog === undefined ? null : (
        <RunDialog selection={dialog} onClose={() => setDialog(undefined)} />
      )}
      {help ? <CiSetup onClose={() => setHelp(false)} /> : null}
    </>
  );
}
