/* One resource: what it is, its columns and tests, its SQL and its history. */

import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { copyText } from "@northgraindata/dsui-adapter-sdk/components/ui/clipboard";
import { Panel } from "@northgraindata/dsui-adapter-sdk/components/ui/panel";
import { History as HistoryStrip } from "@northgraindata/dsui-adapter-sdk/components/ui/run-history";
import { Segments } from "@northgraindata/dsui-adapter-sdk/components/ui/segments";
import { StatusPill } from "@northgraindata/dsui-adapter-sdk/components/ui/status-pill";
import { TabList } from "@northgraindata/dsui-adapter-sdk/components/ui/tab-list";
import { useData } from "@northgraindata/dsui-adapter-sdk/components/ui/use-data";
import { Button } from "@northgraindata/dsui-ui";
import { useMemo, useState } from "react";
import { art } from "../art";
import type { Mark as ResourceMarkData, ResourceView } from "../views/resource";
import { Lineage } from "./catalog-lineage";
import { brandLogos } from "./docs/brands.generated";
import { Glyph, TypeMark } from "./docs/marks";
import { Source } from "./docs/source";
import { Plot, type Point } from "./proto/plot";
import { protoStyles } from "./proto/styles";
import { stamp, stampSeconds } from "./proto/time";
import RunActions, { RunLauncher } from "./run-actions";
import { useCatalog } from "./use-catalog";

type Go = (path: string) => void;

const resourcePath = (key: string) => `/catalog/${encodeURIComponent(key)}`;
const testPath = (key: string) => `/tests/${encodeURIComponent(key)}`;
const runPath = (id: string) => `/runs/${encodeURIComponent(id)}`;

function Mark({ item, size }: { item: ResourceMarkData; size: number }) {
  return (
    <TypeMark
      type={item.type}
      size={size}
      brand={item.brand && brandLogos[item.brand] ? item.brand : undefined}
    />
  );
}

function TestCount({ item }: { item: ResourceView }) {
  const total = item.tests.length;
  if (!total) return <span className="ax-muted">No tests</span>;
  const counted = (...statuses: string[]) =>
    item.tests.filter((test) => statuses.includes(test.status ?? "")).length;
  const pass = counted("pass");
  const fail = counted("fail", "error");
  const warn = counted("warn");
  const skipped = counted("skipped");
  const other = total - pass - fail - warn;
  const [tone, text] = fail
    ? ["unavailable", `${fail} failed`]
    : warn
      ? ["warning", `${warn} warn`]
      : other
        ? ["skipped", `${other} ${skipped === other ? "skipped" : "not run"}`]
        : ["healthy", `${pass} passed`];
  return (
    <span
      className="db-tests"
      data-state={tone}
      title={`${pass} of ${total} passed`}
    >
      <Glyph name={tone === "healthy" ? "check" : "alert"} size={12} />
      {text}
    </span>
  );
}

const sameColumn = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();

function TestRows({
  item,
  column,
  go,
}: {
  item: ResourceView;
  column: string;
  go: Go;
}) {
  const rows = item.tests.filter((test) => sameColumn(test.column, column));
  return (
    <>
      {rows.map((test) => {
        const { label, tone } = test;
        return (
          <button
            type="button"
            className="db-test-chip"
            data-state={tone}
            key={test.key}
            title={`${test.name}: ${label}`}
            onClick={() => go(testPath(test.key))}
          >
            <i className="ax-dot" data-state={tone} />
            {test.kind === "singular" ? test.name : test.kind}
          </button>
        );
      })}
    </>
  );
}

function Columns({ item, go }: { item: ResourceView; go: Go }) {
  const [search, setSearch] = useState("");
  const rows = item.columns.filter((column) =>
    column.name.toLowerCase().includes(search.toLowerCase()),
  );
  const documented = item.columns.filter((column) => column.description).length;
  const tested = item.columns.filter((column) =>
    item.tests.some((test) => sameColumn(test.column, column.name)),
  ).length;
  const wide = item.tests.filter(
    (test) =>
      !item.columns.some((column) => sameColumn(column.name, test.column)),
  );
  return (
    <>
      <div className="db-columns-head">
        <label className="ax-search">
          <Glyph name="search" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Find a column"
            aria-label="Find a column"
          />
        </label>
        <span>
          {documented} of {item.columns.length} documented · {tested} of{" "}
          {item.columns.length} tested
        </span>
      </div>
      <Panel flush>
        <div className="ax-table db-column-table" data-dsui-scroll>
          <div className="ax-thead">
            <span>Column</span>
            <span>Type</span>
            <span>Description</span>
            <span>Tests</span>
          </div>
          {rows.map((column) => (
            <div className="ax-tr ax-tr-static" key={column.name}>
              <button
                type="button"
                className="db-column-name"
                title="Copy the column name"
                onClick={() => copyText(column.name, "Column name")}
              >
                <code>{column.name}</code>
              </button>
              <code className="db-type">{column.type}</code>
              <span title={column.description}>
                {column.description || <small>No description</small>}
              </span>
              <span className="db-chips">
                <TestRows item={item} column={column.name} go={go} />
              </span>
            </div>
          ))}
        </div>
        {rows.length ? null : <p className="ax-empty">No column matches.</p>}
      </Panel>
      {wide.length ? (
        <Panel title="Tests on other columns or the whole table">
          <span className="db-chips">
            {wide.map((test) => (
              <button
                type="button"
                className="db-test-chip"
                data-state={test.tone}
                key={test.key}
                onClick={() => go(testPath(test.key))}
              >
                <i className="ax-dot" data-state={test.tone} />
                {test.name}
              </button>
            ))}
          </span>
        </Panel>
      ) : null}
    </>
  );
}

function Overview({
  item,
  onTab,
  go,
}: {
  item: ResourceView;
  onTab: (tab: string) => void;
  go: Go;
}) {
  const { label, tone } = item.state;
  const result = item.last;
  const check = item.freshness;
  const { exposures } = item;
  const shown = exposures.length ? exposures : item.parents;
  return (
    <>
      {result?.status === "error" ? (
        <section className="db-error">
          <strong>The last run failed {stamp(result.startedAt)}</strong>
          <pre>{result.message}</pre>
          <Button
            size="small"
            variant="secondary"
            onClick={() => go(runPath(result.runId))}
          >
            Open run
          </Button>
        </section>
      ) : null}
      {item.blocker ? (
        <p className="db-note">
          <Glyph name="alert" size={14} />
          Skipped because{" "}
          <button
            type="button"
            className="ax-link"
            onClick={() => go(resourcePath(item.blocker?.key ?? ""))}
          >
            {item.blocker.name}
          </button>{" "}
          upstream failed.
        </p>
      ) : null}
      <div className="db-facts">
        <article>
          <small>{item.type === "source" ? "Freshness" : "Last result"}</small>
          <StatusPill tone={tone} label={label} />
          <p>
            {check
              ? [
                  `Data loaded ${check.loadedAt ? stamp(check.loadedAt) : "never"}.`,
                  check.warnHours ? `Warns after ${check.warnHours} h.` : "",
                  check.errorHours ? `Errors after ${check.errorHours} h.` : "",
                ].join(" ")
              : result
                ? `${stampSeconds(result.startedAt)}${result.rows ? ` · ${result.rows.toLocaleString("en")} rows` : ""}`
                : ""}
          </p>
        </article>
        {item.columns.length ? (
          <article>
            <small>Tests</small>
            <TestCount item={item} />
            <p>
              <button
                type="button"
                className="ax-link"
                onClick={() => onTab("Columns")}
              >
                {item.tests.length} defined
              </button>
            </p>
          </article>
        ) : null}
        <article>
          <small>Used by</small>
          <strong>{item.directDownstream} directly</strong>
          <p>
            {item.totalDownstream} in total
            {exposures.length
              ? `, including ${exposures.length} exposure${exposures.length === 1 ? "" : "s"}`
              : ""}
          </p>
        </article>
      </div>
      <div className="ax-split">
        <Panel title="Definition">
          <dl className="db-dl">
            {item.relation ? (
              <div>
                <dt>Relation</dt>
                <dd>
                  <code>{item.relation}</code>
                </dd>
              </div>
            ) : null}
            {item.materialized ? (
              <div>
                <dt>Materialized</dt>
                <dd>{item.materialized}</dd>
              </div>
            ) : null}
            {item.path ? (
              <div>
                <dt>File</dt>
                <dd>
                  <code>{item.path}</code>
                </dd>
              </div>
            ) : null}
            {item.owner ? (
              <div>
                <dt>Owner</dt>
                <dd>{item.owner}</dd>
              </div>
            ) : null}
            {item.tags.length ? (
              <div>
                <dt>Tags</dt>
                <dd className="db-chips">
                  {item.tags.map((tag) => (
                    <button
                      type="button"
                      className="ax-chip-tag"
                      key={tag}
                      onClick={() =>
                        go(`/catalog?tag=${encodeURIComponent(tag)}`)
                      }
                    >
                      {tag}
                    </button>
                  ))}
                </dd>
              </div>
            ) : null}
          </dl>
        </Panel>
        <Panel
          title={
            exposures.length
              ? "What people see that depends on this"
              : "Depends on"
          }
        >
          <div className="db-links">
            {shown.map((other) => (
              <button
                type="button"
                key={other.key}
                onClick={() => go(resourcePath(other.key))}
              >
                <Mark item={other} size={20} />
                {other.name}
              </button>
            ))}
            {shown.length ? null : <small>Nothing</small>}
          </div>
        </Panel>
      </div>
    </>
  );
}

function Code({ item }: { item: ResourceView }) {
  const [view, setView] = useState<"raw" | "compiled">("raw");
  const text = view === "raw" ? item.sql : item.compiledSql;
  return (
    <>
      <div className="db-columns-head">
        <Segments
          label="SQL"
          value={view}
          onChange={setView}
          options={[
            { value: "raw", label: "As written" },
            { value: "compiled", label: "Compiled" },
          ]}
        />
        {view === "raw" ? <code>{item.path}</code> : null}
        <span className="ax-grow" />
        {text ? (
          <Button
            size="small"
            variant="secondary"
            onClick={() => copyText(text, "SQL")}
          >
            <Glyph name="copy" size={13} />
            Copy
          </Button>
        ) : null}
      </div>
      {text ? (
        <Source text={text} />
      ) : (
        <p className="ax-empty">
          dbt has not compiled it in the manifest read here. Run dbt compile.
        </p>
      )}
    </>
  );
}

function History({ item, go }: { item: ResourceView; go: Go }) {
  const found = item.history;
  const points: Point[] = [...found].reverse().map((run) => ({
    id: run.runId,
    at: run.startedAt,
    values: { seconds: run.seconds, rows: run.rows ?? 0 },
    to: runPath(run.runId),
    note: `${run.label} · run ${run.runId.slice(0, 8)}`,
  }));
  const seconds = {
    id: "seconds",
    label: "Duration",
    show: (value: number) => `${value.toFixed(1)}s`,
  };
  return found.length ? (
    <>
      <Plot
        go={go}
        title={found.length === 1 ? "Last run" : `Last ${found.length} runs`}
        points={points}
        series={
          found.some((run) => run.rows)
            ? [
                seconds,
                {
                  id: "rows",
                  label: "Rows",
                  show: (value) => Math.round(value).toLocaleString("en"),
                },
              ]
            : [seconds]
        }
      />
      <Panel flush>
        <div className="ax-table db-history-table" data-dsui-scroll>
          <div className="ax-thead">
            <span />
            <span>Started</span>
            <span>Result</span>
            <span>Duration</span>
            <span>Run</span>
          </div>
          {found.map((run) => (
            <button
              type="button"
              className="ax-tr"
              key={run.runId}
              onClick={() => go(runPath(run.runId))}
            >
              <i className="ax-dot" data-state={run.tone} />
              <span>{stampSeconds(run.startedAt)}</span>
              <span>{run.label}</span>
              <span>{run.seconds.toFixed(1)}s</span>
              <code title={run.runId}>{run.runId.slice(0, 13)}</code>
            </button>
          ))}
        </div>
      </Panel>
    </>
  ) : (
    <p className="ax-empty">No run in the history built this.</p>
  );
}

/** What names a resource in a dbt selection. */
function selectorOf(item: ResourceView) {
  if (item.type === "source") return `source:${item.name}+`;
  return ["exposure", "metric", "semantic_model"].includes(item.type)
    ? `${item.type}:${item.name}`
    : item.name;
}

/** The graph around one resource: everything above and below it. */
function Around({
  client,
  focus,
}: {
  client: ComponentProps["client"];
  focus: string;
}) {
  const { index, error } = useCatalog(client);
  const [run, setRun] = useState<string>();
  if (!index)
    return <p className="ax-empty">{error ?? "Reading the lineage…"}</p>;
  const keys = [
    focus,
    ...index.reach([focus], "up"),
    ...index.reach([focus], "down"),
  ];
  return (
    <div className="db-resource-lineage">
      <Lineage
        index={index}
        items={keys.flatMap((key) => index.byKey.get(key) ?? [])}
        stateKey={`dbt:resource:${focus}`}
        openAll
        focusKey={focus}
        onRun={setRun}
        go={(path) => client.navigate(path)}
      />
      {run === undefined ? null : (
        <RunLauncher
          client={client}
          selection={run}
          onClose={() => setRun(undefined)}
        />
      )}
    </div>
  );
}

function ResourcePage({
  client,
  renderNode,
  item,
  initial,
}: {
  client: ComponentProps["client"];
  renderNode: ComponentProps["renderNode"];
  item: ResourceView;
  initial: string;
}) {
  const go: Go = (path) => client.navigate(path);
  const hasCode = Boolean(item.sql);
  const tabs = [
    "Overview",
    ...(item.columns.length ? ["Columns"] : []),
    ...(hasCode ? ["Code"] : []),
    "Lineage",
    ...(item.runnable && item.materialized !== "ephemeral" ? ["Runs"] : []),
  ];
  const wanted = tabs.find((tab) => tab.toLowerCase() === initial);
  const [tab, setTab] = useState(wanted ?? "Overview");
  const selector = selectorOf(item);
  const downstream =
    item.type === "source"
      ? selector
      : item.runnable
        ? `${selector}+`
        : undefined;
  return (
    <>
      <header className="ax-header">
        <nav className="ax-crumbs">
          <button type="button" onClick={() => go("/catalog")}>
            Catalog
            <span aria-hidden="true">/</span>
          </button>
          {item.folder ? (
            <button type="button" onClick={() => go("/catalog")}>
              {item.folder}
              <span aria-hidden="true">/</span>
            </button>
          ) : null}
        </nav>
        <div className="ax-header-row">
          <img
            className="db-art"
            src={art.catalog}
            alt=""
            width={52}
            height={52}
          />
          <div className="ax-header-text">
            <h1>{item.name}</h1>
            {item.description ? <p>{item.description}</p> : null}
            <div className="ax-meta">
              <StatusPill tone={item.state.tone} label={item.state.label} />
              <span className="db-type-chip">
                <Mark item={item} size={20} />
                {item.typeName}
                {item.materialized ? ` · ${item.materialized}` : ""}
              </span>
              {item.runnable ? <HistoryStrip value={item.strip} /> : null}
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
                  props: {
                    place: "resource",
                    resourceKey: item.key,
                    copy: selector,
                    select: downstream,
                  },
                },
              }}
            />
          </div>
        </div>
      </header>
      <TabList
        items={tabs.map((label) => ({ label }))}
        selected={tabs.indexOf(tab)}
        onSelect={(index) => setTab(tabs[index] ?? "Overview")}
      />
      {tab === "Overview" ? (
        <Overview item={item} onTab={setTab} go={go} />
      ) : null}
      {tab === "Columns" ? <Columns item={item} go={go} /> : null}
      {tab === "Code" ? <Code item={item} /> : null}
      {tab === "Lineage" ? <Around client={client} focus={item.key} /> : null}
      {tab === "Runs" ? <History item={item} go={go} /> : null}
    </>
  );
}

export default function Resource({ client, node, renderNode }: ComponentProps) {
  const { resourceKey = "", tab = "" } =
    (node.kind === "custom"
      ? (node.props.props as { resourceKey?: string; tab?: string } | undefined)
      : undefined) ?? {};
  const source = useMemo(
    () => ({
      kind: "resource-binding" as const,
      resourceId: "resource-view",
      input: { key: resourceKey },
      refresh: { kind: "poll" as const, intervalMs: 30_000 },
    }),
    [resourceKey],
  );
  const { data, error, reload } = useData<ResourceView[]>(client, source);
  const item = data?.[0];
  return (
    <div className="dbt-page">
      <style>{protoStyles}</style>
      {item ? (
        <ResourcePage
          key={item.key}
          client={client}
          renderNode={renderNode}
          item={item}
          initial={tab}
        />
      ) : data ? (
        <p className="ax-empty">The project has no such resource.</p>
      ) : error ? (
        <div className="ax-empty" role="alert">
          {error}{" "}
          <button type="button" className="ax-link" onClick={reload}>
            Try again
          </button>
        </div>
      ) : (
        <p className="ax-empty" role="status">
          Reading the resource…
        </p>
      )}
    </div>
  );
}
