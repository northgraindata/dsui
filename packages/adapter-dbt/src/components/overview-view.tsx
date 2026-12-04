/* Overview: what failed, then freshness and where the time goes. */

import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { Panel } from "@northgraindata/dsui-adapter-sdk/components/ui/panel";
import { History as HistoryStrip } from "@northgraindata/dsui-adapter-sdk/components/ui/run-history";
import { StatusPill } from "@northgraindata/dsui-adapter-sdk/components/ui/status-pill";
import { useData } from "@northgraindata/dsui-adapter-sdk/components/ui/use-data";
import { Button, ConfirmDialog } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { art } from "../art";
import type { Overview } from "../views/home";
import { brandLogos } from "./docs/brands.generated";
import { Glyph, TypeMark } from "./docs/marks";
import { protoStyles } from "./proto/styles";
import { stamp, stampSeconds } from "./proto/time";
import RunActions, { RunLauncher } from "./run-actions";
import { startRun } from "./start-run";

type Go = (path: string) => void;
type Failure = Overview["failures"]["items"][number];

const FAILURES_SHOWN = 3;

function FailureRow({
  failure,
  open,
  onToggle,
  onRun,
  go,
}: {
  failure: Failure;
  open: boolean;
  onToggle: () => void;
  onRun?: () => void;
  go: Go;
}) {
  return (
    <article>
      <div className="ax-failure-line">
        <button
          type="button"
          className="ax-failure-main"
          aria-expanded={open}
          onClick={onToggle}
        >
          <Glyph name={open ? "down" : "right"} size={14} />
          <span>
            <span className="ax-failure-title">
              <strong>{failure.title}</strong>
              {failure.streak > 1 ? <b>{failure.streak} in a row</b> : null}
            </span>
            <code>{failure.cause}</code>
            <small>
              <em>{failure.kind}</em>
              {failure.on ? ` on ${failure.on}` : ""} · run{" "}
              {failure.runId.slice(0, 13)} · {stamp(failure.startedAt)}
            </small>
          </span>
        </button>
        <HistoryStrip value={failure.strip} />
        <span className="ax-row-actions">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Open ${failure.title}`}
            title={`Open ${failure.title}`}
            onClick={() => go(failure.path)}
          >
            <Glyph name="external" />
          </Button>
          {onRun ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Run ${failure.title} again`}
              title={`Run ${failure.title} again`}
              onClick={onRun}
            >
              <Glyph name="retry" />
            </Button>
          ) : null}
        </span>
      </div>
      {open ? (
        <pre className="ax-log">
          {failure.log.map((line, index) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: a log only grows
              key={index}
              data-error={
                line === failure.cause || /ERROR|FAIL |Error/.test(line)
              }
            >
              {line}
            </span>
          ))}
        </pre>
      ) : null}
    </article>
  );
}

function Failures({
  data,
  onRun,
  go,
}: {
  data: Overview;
  onRun: (selection: string) => void;
  go: Go;
}) {
  const [open, setOpen] = useState("");
  const { total, items, also } = data.failures;
  if (!(total || also.length))
    return (
      <section className="ax-calm">
        <span className="ax-calm-icon">
          <Glyph name="check" size={22} />
        </span>
        <div>
          <h2>{data.hasResults ? "Nothing is failing" : "No results yet"}</h2>
          <p>
            {data.hasResults
              ? "Every model built, every test passed and every checked source is fresh, as of each one's latest result."
              : "Run dbt build, and the results show here."}
          </p>
        </div>
        <Button variant="secondary" onClick={() => go("/runs")}>
          See past runs
        </Button>
      </section>
    );
  return (
    <section className="ax-failures" aria-label="Failing now">
      <header>
        <h2>Failing now</h2>
        {total ? <b>{total}</b> : null}
        <span className="ax-grow" />
        {total > FAILURES_SHOWN ? (
          <button
            type="button"
            className="ax-link"
            onClick={() => go("/tests?state=fail")}
          >
            Show all {total} failures
          </button>
        ) : null}
      </header>
      {items.map((failure) => (
        <FailureRow
          key={failure.id}
          failure={failure}
          open={open === failure.id}
          onToggle={() => setOpen(open === failure.id ? "" : failure.id)}
          // A pushed project runs in CI, so nothing can be run again here.
          onRun={
            data.method === "push" ? undefined : () => onRun(failure.select)
          }
          go={go}
        />
      ))}
      {also.length ? (
        <footer className="ax-failures-also">
          {items.length ? <span>Also</span> : null}
          {also.map((item) => (
            <button
              type="button"
              key={item.label}
              onClick={() => go(item.path)}
            >
              {item.label}
              <Glyph name="right" size={12} />
            </button>
          ))}
        </footer>
      ) : null}
    </section>
  );
}

function Freshness({ data, go }: { data: Overview["freshness"]; go: Go }) {
  return (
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
      {data.sources.map((source) => (
        <button
          type="button"
          className="ax-row"
          key={source.key}
          onClick={() => go(source.path)}
        >
          <i
            className="ax-dot"
            data-state={source.tone}
            role="img"
            aria-label={source.label}
          />
          <TypeMark
            type="source"
            size={22}
            brand={
              source.brand && brandLogos[source.brand]
                ? source.brand
                : undefined
            }
          />
          <strong>{source.name}</strong>
          <small>
            loaded {source.loadedAt ? stamp(source.loadedAt) : "never"}
            {source.warnHours ? ` · warns after ${source.warnHours} h` : ""}
          </small>
          <Glyph name="right" size={13} />
        </button>
      ))}
      {data.sources.length ? (
        data.checkedAt ? (
          <p className="db-checked">Checked {stamp(data.checkedAt)}</p>
        ) : null
      ) : (
        <p className="ax-empty">
          No freshness check has run. Run dbt source freshness.
        </p>
      )}
    </Panel>
  );
}

function LatestBuild({ build, go }: { build: Overview["build"]; go: Go }) {
  return (
    <Panel
      title="Latest build"
      aside={
        build ? (
          <button
            type="button"
            className="ax-link"
            onClick={() => go(build.path)}
          >
            Open run
          </button>
        ) : null
      }
    >
      {build ? (
        <>
          <p className="db-latest">
            <StatusPill tone={build.tone} label={build.label} />
            <small>{stamp(build.startedAt)}</small>
          </p>
          <div
            className="db-summary-bar"
            role="img"
            aria-label={build.summary
              .map((part) => `${part.value} ${part.label.toLowerCase()}`)
              .join(", ")}
          >
            {build.summary.map((part) =>
              part.value ? (
                <i
                  key={part.label}
                  data-state={part.tone}
                  style={{
                    flexGrow: Math.max(part.value, build.total * 0.02),
                  }}
                />
              ) : null,
            )}
          </div>
          <p className="ax-legend db-legend">
            {build.summary.map((part) => (
              <span key={part.label}>
                <i className="ax-dot" data-state={part.tone} />
                {part.value} {part.label.toLowerCase()}
              </span>
            ))}
          </p>
        </>
      ) : (
        <p className="ax-muted">No build yet.</p>
      )}
    </Panel>
  );
}

function Running({
  client,
  running,
  go,
}: {
  client: ComponentProps["client"];
  running: NonNullable<Overview["running"]>;
  go: Go;
}) {
  const [cancel, setCancel] = useState<string>();
  return (
    <Panel title="Running now" flush>
      {running.map((run) => (
        <div className="db-active" key={run.id}>
          <button type="button" className="ax-row" onClick={() => go(run.path)}>
            <StatusPill tone={run.tone} label={run.label} />
            <strong>{run.name}</strong>
            <small>{run.cause}</small>
          </button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Cancel run ${run.id}`}
            title="Cancel run"
            onClick={() => setCancel(run.id)}
          >
            <Glyph name="stop" />
          </Button>
        </div>
      ))}
      {running.length ? null : (
        <p className="ax-empty">No run is in progress.</p>
      )}
      {cancel ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => (open ? undefined : setCancel(undefined))}
          title={`Cancel run ${cancel}?`}
          description="dbt Cloud stops the run. Models already built stay."
          confirmLabel="Cancel run"
          cancelLabel="Keep it"
          tone="danger"
          onConfirm={async () =>
            startRun(client, {
              actionId: "cancel-run",
              input: { runId: cancel },
              line: `Run ${cancel}`,
              started: "Cancelling the run",
            })
          }
        />
      ) : null}
    </Panel>
  );
}

const source = {
  kind: "resource-binding" as const,
  resourceId: "overview-page",
  input: undefined,
  refresh: { kind: "poll" as const, intervalMs: 10_000 },
};

export default function OverviewView({ client, renderNode }: ComponentProps) {
  const { data: rows, error, reload } = useData<Overview[]>(client, source);
  const [selection, setSelection] = useState<string>();
  const data = rows?.[0];
  const go: Go = (path) => client.navigate(path);
  return (
    <div className="dbt-page">
      <style>{protoStyles}</style>
      {data ? (
        <>
          <header className="ax-header">
            <div className="ax-header-row">
              <img
                className="db-art"
                src={art.home}
                alt=""
                width={52}
                height={52}
              />
              <div className="ax-header-text">
                <h1>Overview</h1>
                <div className="ax-meta">
                  {data.method === "push" ? (
                    <span>
                      Last push{" "}
                      {data.lastPushAt
                        ? stampSeconds(data.lastPushAt)
                        : "never"}
                    </span>
                  ) : null}
                  {data.facts.map((fact) => (
                    <span key={fact}>{fact}</span>
                  ))}
                </div>
              </div>
              <div className="ax-header-actions">
                <RunActions
                  client={client}
                  renderNode={renderNode}
                  node={{
                    kind: "custom",
                    props: {
                      component: "dbt/run-actions",
                      props: { place: "overview" },
                    },
                  }}
                />
              </div>
            </div>
          </header>
          <Failures data={data} onRun={setSelection} go={go} />
          <div className="ax-split">
            <Freshness data={data.freshness} go={go} />
            <div className="ax-stack">
              <LatestBuild build={data.build} go={go} />
              <Panel title="Slowest in the last full build">
                {data.slowest.map((item) => (
                  <button
                    type="button"
                    className="db-slow"
                    key={item.key}
                    onClick={() => go(item.path)}
                  >
                    <span>
                      <code>{item.name}</code>
                      <small>{item.seconds.toFixed(1)}s</small>
                    </span>
                    <i
                      style={{
                        width: `${(item.seconds / (data.slowest[0]?.seconds || 1)) * 100}%`,
                      }}
                    />
                  </button>
                ))}
                {data.slowest.length ? null : (
                  <p className="ax-muted">No full build in the history.</p>
                )}
              </Panel>
            </div>
          </div>
          {data.running ? (
            <Running client={client} running={data.running} go={go} />
          ) : null}
          {selection === undefined ? null : (
            <RunLauncher
              client={client}
              selection={selection}
              onClose={() => setSelection(undefined)}
            />
          )}
        </>
      ) : error ? (
        <div className="ax-empty" role="alert">
          {error}{" "}
          <button type="button" className="ax-link" onClick={reload}>
            Try again
          </button>
        </div>
      ) : (
        <p className="ax-empty" role="status">
          Reading the project…
        </p>
      )}
    </div>
  );
}
