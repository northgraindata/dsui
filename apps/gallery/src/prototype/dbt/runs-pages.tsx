/* Runs, and one run with its threads, results, log and artifacts. */
import { Button, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import {
  Choice,
  Empty,
  Search,
  Segments,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { Row, RowControls } from "../shared/row";
import { hms, stampSeconds } from "../shared/time";
import { useTip } from "../shared/tip";
import { Act, go, Panel, Tabs } from "../shared/ui";
import { mode } from "./mode";
import { copy, Header, nodePath, RunPill, runPath } from "./parts";
import { resourceByKey } from "./project";
import { RunDialog } from "./run-dialog";
import {
  commandLine,
  type Invocation,
  isActive,
  jobs,
  logOf,
  nodeName,
  type Result,
  resultsOf,
  runs,
} from "./runs";
import { resultState, runStates } from "./states";

const jobName = (run: Invocation) =>
  jobs.find((job) => job.id === run.job)?.name;
const bad = (result: Result) =>
  result.status === "error" || result.status === "fail";

/** How a run's results divide, drawn and said. */
function Outcome({ run }: { run: Invocation }) {
  if (run.command === "source freshness")
    return <small>Source freshness</small>;
  if (run.status === "queued") return <small>Not started</small>;
  const results = resultsOf(run);
  const parts: [string, string, number][] = [
    [
      "success",
      "passed",
      results.filter(
        (item) => item.status === "success" || item.status === "pass",
      ).length,
    ],
    ["failed", "failed", results.filter(bad).length],
    [
      "up_for_retry",
      "warned",
      results.filter((item) => item.status === "warn").length,
    ],
    [
      "skipped",
      "skipped",
      results.filter((item) => item.status === "skipped").length,
    ],
  ];
  const text = parts
    .filter(([, , count]) => count)
    .map(([, label, count]) => `${count} ${label}`)
    .join(", ");
  return (
    <span className="db-outcome">
      <span
        className="db-summary-bar"
        role="img"
        aria-label={text}
        title={text}
      >
        {parts.map(([tone, , count]) =>
          count ? (
            <i
              key={tone}
              data-state={tone}
              style={{ flexGrow: Math.max(count, results.length * 0.03) }}
            />
          ) : null,
        )}
      </span>
      <small>{text}</small>
    </span>
  );
}

const views: Record<string, (run: Invocation) => boolean> = {
  all: () => true,
  error: (run) => run.status === "error",
  active: isActive,
  success: (run) => run.status === "success",
  cancelled: (run) => run.status === "cancelled",
};

export function Runs({ query }: { query: URLSearchParams }) {
  const [filters, setFilters] = useRemembered(
    `dbt:runs:${query.get("job") ?? ""}`,
    {
      state: "all",
      job: query.get("job") ?? "",
      command: "",
      target: "",
      search: "",
    },
  );
  const matching = runs.filter(
    (run) =>
      (!filters.job || run.job === filters.job) &&
      (!filters.command || run.command === filters.command) &&
      (!filters.target || run.target === filters.target) &&
      (!filters.search || run.id === filters.search.trim()),
  );
  const rows = matching.filter(views[filters.state] ?? (() => true));
  const { visible, pager } = usePages(
    "dbt:runs",
    rows,
    JSON.stringify(filters),
  );
  const longest = Math.max(1, ...visible.map((run) => run.seconds));
  const change = (next: Partial<typeof filters>) =>
    setFilters({ ...filters, ...next });
  const segment = (value: string, label: string, tone?: string) => ({
    value,
    label,
    tone,
    count: matching.filter(views[value] ?? (() => true)).length,
  });
  const [starting, setStarting] = useState(false);
  return (
    <>
      <Header
        art="runs"
        title="Runs"
        actions={
          mode === "local" ? (
            <Button onClick={() => setStarting(true)}>
              <Glyph name="play" />
              Run dbt
            </Button>
          ) : null
        }
      />
      {starting ? <RunDialog onClose={() => setStarting(false)} /> : null}
      <Toolbar>
        <Segments
          label="Status"
          value={filters.state}
          onChange={(state) => change({ state })}
          options={[
            segment("all", "All"),
            segment("error", "Failed", "failed"),
            ...(mode === "cloud"
              ? [
                  segment("active", "In progress", "running"),
                  segment("cancelled", "Cancelled", "removed"),
                ]
              : []),
            segment("success", "Succeeded", "success"),
          ]}
        />
      </Toolbar>
      <Toolbar>
        <Search
          label="Full run ID"
          value={filters.search}
          onChange={(search) => change({ search })}
        />
        {mode === "cloud" ? (
          <Choice
            all="All jobs"
            value={filters.job}
            options={jobs.map((job) => job.id)}
            names={Object.fromEntries(jobs.map((job) => [job.id, job.name]))}
            onChange={(job) => change({ job })}
          />
        ) : null}
        {mode === "cloud" ? null : (
          <>
            <Choice
              all="All commands"
              value={filters.command}
              options={unique(runs.map((run) => run.command))}
              onChange={(command) => change({ command })}
            />
            <Choice
              all="All targets"
              value={filters.target}
              options={unique(runs.map((run) => run.target))}
              onChange={(target) => change({ target })}
            />
          </>
        )}
      </Toolbar>
      <Panel flush>
        <div className="ax-table db-run-table" data-dsui-scroll>
          <div className="ax-thead">
            <span />
            <span>Run</span>
            <span>Command</span>
            <span>Results</span>
            <span>Started</span>
            <span>Duration</span>
            <span />
          </div>
          {visible.map((run) => {
            const [label, tone] = runStates[run.status];
            return (
              <Row
                key={run.id}
                to={runPath(run.id)}
                label={`Run ${run.id}, ${label}`}
              >
                <i
                  className="ax-dot"
                  data-state={tone}
                  role="img"
                  aria-label={label}
                />
                <span className="db-two">
                  <strong title={jobName(run) ?? run.id}>
                    {jobName(run) ?? run.id}
                  </strong>
                  <small>
                    {mode === "cloud" ? `${run.id} · ` : ""}
                    {run.cause}
                    {run.branch && run.branch !== "main"
                      ? ` · ${run.branch}`
                      : ""}
                  </small>
                </span>
                <code title={commandLine(run)}>{commandLine(run)}</code>
                <Outcome run={run} />
                <span>
                  {run.status === "queued" ? "—" : stampSeconds(run.started)}
                </span>
                <span className="ax-duration">
                  {run.seconds ? (
                    <>
                      <code>{hms(run.seconds)}</code>
                      <i
                        data-state={tone}
                        style={{
                          width: `${Math.max(3, (run.seconds / longest) * 46)}px`,
                        }}
                      />
                    </>
                  ) : (
                    "—"
                  )}
                </span>
                <RowControls>
                  {mode === "cloud" && isActive(run) ? (
                    <Act
                      iconOnly
                      icon="stop"
                      label="Cancel run"
                      title={`Cancel run ${run.id}?`}
                      description="dbt Cloud stops the run. Models already built stay."
                    />
                  ) : null}
                </RowControls>
              </Row>
            );
          })}
        </div>
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered={runs.length > 0}
            onClear={() =>
              change({
                state: "all",
                job: "",
                command: "",
                target: "",
                search: "",
              })
            }
          />
        )}
      </Panel>
    </>
  );
}

/** One lane for each thread, as dbt filled them. */
function Threads({
  run,
  picked,
  onPick,
}: {
  run: Invocation;
  picked: string;
  onPick: (node: string) => void;
}) {
  const tip = useTip();
  const results = resultsOf(run).filter((item) => item.seconds > 0);
  const total = Math.max(1, ...results.map((item) => item.from + item.seconds));
  const percent = (value: number) => `${(value / total) * 100}%`;
  const lanes = Array.from({ length: run.threads }, (_, thread) =>
    results.filter((item) => item.thread === thread),
  );
  const busy =
    results.reduce((sum, item) => sum + item.seconds, 0) /
    (total * run.threads);
  return (
    <Panel
      title={`${run.threads} threads`}
      aside={
        <small>
          Threads were working {Math.round(busy * 100)}% of the time. Select a
          bar for details.
        </small>
      }
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: only hides the tooltip */}
      <div className="db-threads" onMouseLeave={tip.hide}>
        <div className="db-thread db-thread-axis" aria-hidden="true">
          <span />
          <span>
            {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
              <small key={tick} style={{ left: `${tick * 100}%` }}>
                {hms(total * tick)}
              </small>
            ))}
          </span>
        </div>
        {lanes.map((lane, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a thread is its number
          <div className="db-thread" key={index}>
            <small>Thread {index + 1}</small>
            <span>
              {lane.map((item) => {
                const [label, tone] = resultState(item.status);
                const model = resourceByKey.has(item.node);
                return (
                  <button
                    type="button"
                    key={item.node}
                    data-state={tone}
                    data-test={!model}
                    aria-pressed={picked === item.node}
                    aria-label={`${nodeName(item.node)}, ${label}, ${item.seconds.toFixed(1)} seconds`}
                    tabIndex={model || bad(item) ? 0 : -1}
                    style={{
                      left: percent(item.from),
                      width: percent(item.seconds),
                    }}
                    onClick={() =>
                      onPick(picked === item.node ? "" : item.node)
                    }
                    onMouseEnter={(event) =>
                      tip.show(
                        event,
                        <>
                          <strong>{nodeName(item.node)}</strong>
                          <span>
                            {model ? "" : "Test · "}
                            {label} · {item.seconds.toFixed(1)}s
                          </span>
                          <span>Started at {hms(item.from)}</span>
                        </>,
                      )
                    }
                  />
                );
              })}
            </span>
          </div>
        ))}
      </div>
      {tip.node}
    </Panel>
  );
}

/** The newest earlier run of the same command, to compare durations with. */
const previousOf = (run: Invocation) =>
  runs.find(
    (other) =>
      other.started < run.started &&
      other.command === run.command &&
      other.select === run.select &&
      !isActive(other) &&
      other.status !== "cancelled",
  );

function Results({ run }: { run: Invocation }) {
  const previous = previousOf(run);
  const before = new Map(
    (previous ? resultsOf(previous) : []).map((item) => [
      item.node,
      item.seconds,
    ]),
  );
  const change = (item: Result) => {
    const was = before.get(item.node);
    return was && item.seconds ? item.seconds - was : 0;
  };
  const [filters, setFilters] = useState({
    state: "all",
    search: "",
    sort: "order",
  });
  const all = resultsOf(run);
  const states: Record<string, (item: Result) => boolean> = {
    all: () => true,
    bad,
    warn: (item) => item.status === "warn",
    skipped: (item) => item.status === "skipped",
    slower: (item) =>
      change(item) > 3 && change(item) > (before.get(item.node) ?? 0) * 0.25,
  };
  const rows = all
    .filter(states[filters.state] ?? (() => true))
    .filter((item) =>
      nodeName(item.node).includes(filters.search.toLowerCase()),
    )
    .sort((a, b) =>
      filters.sort === "slowest"
        ? b.seconds - a.seconds
        : Number(bad(b)) - Number(bad(a)) || a.from - b.from,
    );
  const { visible, pager } = usePages(
    `dbt:results:${run.id}`,
    rows,
    JSON.stringify(filters),
  );
  const segment = (value: string, label: string, tone?: string) => ({
    value,
    label,
    tone,
    count: all.filter(states[value] ?? (() => true)).length,
  });
  return (
    <>
      <Toolbar>
        <Segments
          label="Result"
          value={filters.state}
          onChange={(state) => setFilters({ ...filters, state })}
          options={[
            segment("all", "All"),
            segment("bad", "Failed", "failed"),
            segment("warn", "Warned", "up_for_retry"),
            segment("skipped", "Skipped", "skipped"),
            ...(previous
              ? [segment("slower", "Slower than before", "up_for_retry")]
              : []),
          ]}
        />
        <span className="ax-grow" />
        <Search
          label="Search results"
          value={filters.search}
          onChange={(search) => setFilters({ ...filters, search })}
        />
        <Segments
          label="Order"
          value={filters.sort}
          onChange={(sort) => setFilters({ ...filters, sort })}
          options={[
            { value: "order", label: "Run order" },
            { value: "slowest", label: "Slowest first" },
          ]}
        />
      </Toolbar>
      {previous ? (
        <p className="db-compare">
          Compared with run{" "}
          <button
            type="button"
            className="ax-link"
            onClick={() => go(runPath(previous.id))}
          >
            {previous.id}
          </button>{" "}
          of {stampSeconds(previous.started)}
        </p>
      ) : null}
      <Panel flush>
        <div className="ax-table db-result-table" data-dsui-scroll>
          <div className="ax-thead">
            <span />
            <span>Node</span>
            <span>Result</span>
            <span>Duration</span>
            <span>Change</span>
          </div>
          {visible.map((item) => {
            const [label, tone] = resultState(item.status);
            const delta = change(item);
            return (
              <button
                type="button"
                className="ax-tr"
                key={item.node}
                onClick={() => go(nodePath(item.node))}
              >
                <i className="ax-dot" data-state={tone} />
                <span className="db-two">
                  <strong title={nodeName(item.node)}>
                    {nodeName(item.node)}
                  </strong>
                  <small>{resourceByKey.get(item.node)?.type ?? "test"}</small>
                </span>
                <span title={item.message}>
                  {label}
                  {bad(item) || item.status === "warn"
                    ? `: ${item.message.split("\n").at(0)}`
                    : ""}
                </span>
                <span>
                  {item.seconds ? `${item.seconds.toFixed(1)}s` : "—"}
                </span>
                <span className="db-delta" data-slower={delta > 3}>
                  {Math.abs(delta) >= 1
                    ? `${delta > 0 ? "+" : "−"}${Math.abs(delta).toFixed(1)}s`
                    : "—"}
                </span>
              </button>
            );
          })}
        </div>
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() =>
              setFilters({ state: "all", search: "", sort: "order" })
            }
          />
        )}
      </Panel>
    </>
  );
}

const artifacts: [name: string, size: string][] = [
  ["manifest.json", "4.8 MB"],
  ["run_results.json", "212 KB"],
  ["catalog.json", "640 KB"],
];

export function RunPage({ run }: { run: Invocation }) {
  const freshnessRun = run.command === "source freshness";
  const queued = run.status === "queued";
  const empty = freshnessRun || queued;
  const results = empty ? [] : resultsOf(run);
  const failed = results.filter(bad);
  const [picked, setPicked] = useState("");
  const tabs = empty
    ? ["Log", "Artifacts"]
    : ["Timeline", "Results", "Log", "Artifacts"];
  const [tab, setTab] = useState<string>(tabs[0] as string);
  const detail = results.find((item) => item.node === picked);
  const log =
    freshnessRun || queued
      ? [
          queued
            ? "The run is waiting for a free run slot."
            : "See each source's freshness in the catalog.",
        ]
      : logOf(run);
  const files = freshnessRun
    ? ([["sources.json", "38 KB"]] as typeof artifacts)
    : queued
      ? []
      : artifacts;
  return (
    <>
      <Header
        art="runs"
        title={jobName(run) ?? <code>{run.id}</code>}
        crumbs={[["Runs", "/runs"]]}
        meta={
          <>
            <RunPill status={run.status} />
            {mode === "cloud" ? <code>{run.id}</code> : null}
            <span>{run.cause}</span>
            {run.branch ? (
              <span>
                {run.branch} @ <code>{run.sha}</code>
              </span>
            ) : null}
            <span>Target {run.target}</span>
            {queued ? null : <span>Started {stampSeconds(run.started)}</span>}
            {run.seconds ? <span>Duration {hms(run.seconds)}</span> : null}
          </>
        }
        actions={
          mode === "push" ? null : isActive(run) ? (
            mode === "cloud" ? (
              <Act
                icon="stop"
                label="Cancel run"
                title={`Cancel run ${run.id}?`}
                description="dbt Cloud stops the run. Models already built stay."
              />
            ) : null
          ) : (
            <>
              {failed.length ? (
                <Act
                  variant="default"
                  icon="retry"
                  label="Retry from failure"
                  title="Run again from the point of failure?"
                  description={
                    mode === "cloud"
                      ? "dbt Cloud reruns the job from the failed step."
                      : "Runs dbt retry, which runs what failed and what was skipped."
                  }
                />
              ) : null}
              <Act
                icon="play"
                label="Run again"
                title="Run this command again?"
                description={commandLine(run)}
              />
            </>
          )
        }
      />
      <div className="db-commandline">
        <code>{commandLine(run)}</code>
        <Button
          size="small"
          variant="ghost"
          onClick={() => copy(commandLine(run), "Command")}
        >
          <Glyph name="copy" size={13} />
          Copy
        </Button>
        {empty ? null : <Outcome run={run} />}
      </div>
      {failed.slice(0, 3).map((item) => (
        <section className="db-error" key={item.node}>
          <strong>
            {nodeName(item.node)}{" "}
            {item.status === "fail" ? "failed its test" : "failed"}
          </strong>
          <pre>{item.message}</pre>
          <Button
            size="small"
            variant="secondary"
            onClick={() => go(nodePath(item.node))}
          >
            Open {resourceByKey.has(item.node) ? "model" : "test"}
          </Button>
        </section>
      ))}
      {failed.length > 3 ? (
        <button
          type="button"
          className="ax-link db-more"
          onClick={() => setTab("Results")}
        >
          {failed.length - 3} more failures in Results
        </button>
      ) : null}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "Timeline" ? (
        <>
          <Threads run={run} picked={picked} onPick={setPicked} />
          {detail ? (
            <section className="db-picked">
              <i
                className="ax-dot"
                data-state={resultState(detail.status)[1]}
              />
              <div>
                <strong>{nodeName(detail.node)}</strong>
                <small>
                  {resultState(detail.status)[0]} · {detail.seconds.toFixed(1)}s
                  on thread {detail.thread + 1} · started at {hms(detail.from)}
                </small>
                {detail.message ? <code>{detail.message}</code> : null}
              </div>
              <Button
                size="small"
                variant="secondary"
                onClick={() => go(nodePath(detail.node))}
              >
                Open
              </Button>
            </section>
          ) : null}
        </>
      ) : null}
      {tab === "Results" ? <Results run={run} /> : null}
      {tab === "Log" ? (
        <>
          <div className="db-columns-head">
            <span className="ax-grow" />
            <Button
              size="small"
              variant="secondary"
              onClick={() => copy(log.join("\n"), "Log")}
            >
              <Glyph name="copy" size={13} />
              Copy log
            </Button>
          </div>
          <pre className="ax-log db-log" data-dsui-scroll>
            {log.map((line, index) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: a log only grows
                key={index}
                data-error={/ ERROR | FAIL |Error|Failure/.test(line)}
              >
                {line}
              </span>
            ))}
          </pre>
        </>
      ) : null}
      {tab === "Artifacts" ? (
        <Panel flush>
          {files.map(([name, size]) => (
            <button
              type="button"
              className="ax-row"
              key={name}
              onClick={() => notify.success(`Downloading ${name} (prototype)`)}
            >
              <Glyph name="download" />
              <code>{name}</code>
              <small>{size}</small>
            </button>
          ))}
          {files.length ? null : (
            <p className="ax-empty">A queued run has no artifacts yet.</p>
          )}
          <button
            type="button"
            className="ax-row"
            onClick={() => go("/artifacts")}
          >
            <Glyph name="external" />
            <span>The latest copy of every artifact</span>
          </button>
        </Panel>
      ) : null}
    </>
  );
}
