/* One resource: what it is, its columns and tests, its SQL and its history. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { Segments } from "../shared/list";
import { Plot, type Point } from "../shared/plot";
import { Source } from "../shared/source";
import { stamp, stampSeconds } from "../shared/time";
import { go, Panel, Tabs } from "../shared/ui";
import { Lineage } from "./catalog";
import { mode } from "./mode";
import {
  copy,
  Header,
  NodeStrip,
  Pill,
  ResourceMark,
  resourcePath,
  runPath,
  stateOf,
  TestCount,
  testPath,
  types,
} from "./parts";
import {
  codeOf,
  downstream,
  type Resource,
  reach,
  resourceByKey,
  testsOf,
} from "./project";
import { RunDialog } from "./run-dialog";
import { freshnessByKey, historyOf, latest } from "./runs";
import { resultState, type TestStatus, testStates } from "./states";

const testState = (key: string): [string, string] => {
  const status = latest.get(key)?.result.status as TestStatus | undefined;
  return status ? [...testStates[status]] : ["Not run", "none"];
};

function TestRows({ resource, column }: { resource: string; column?: string }) {
  const rows = testsOf(resource).filter(
    (test) => column === undefined || test.column === column,
  );
  return (
    <>
      {rows.map((test) => {
        const [label, tone] = testState(test.key);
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

function Columns({ item }: { item: Resource }) {
  const [search, setSearch] = useState("");
  const rows = item.columns.filter((column) =>
    column.name.includes(search.toLowerCase()),
  );
  const documented = item.columns.filter((column) => column.description).length;
  const tested = item.columns.filter((column) =>
    testsOf(item.key).some((test) => test.column === column.name),
  ).length;
  const wide = testsOf(item.key).filter(
    (test) => !item.columns.some((column) => column.name === test.column),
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
                onClick={() => copy(column.name, "Column name")}
              >
                <code>{column.name}</code>
              </button>
              <code className="db-type">{column.type}</code>
              <span title={column.description}>
                {column.description || <small>No description</small>}
              </span>
              <span className="db-chips">
                <TestRows resource={item.key} column={column.name} />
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
                data-state={testState(test.key)[1]}
                key={test.key}
                onClick={() => go(testPath(test.key))}
              >
                <i className="ax-dot" data-state={testState(test.key)[1]} />
                {test.name}
              </button>
            ))}
          </span>
        </Panel>
      ) : null}
    </>
  );
}

function Code({ item }: { item: Resource }) {
  const code = codeOf(item);
  const [view, setView] = useState("raw");
  if (!code) return null;
  const text = view === "raw" ? code.raw : code.compiled;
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
        <code>
          {view === "raw" ? item.path : `target/compiled/acme/${item.path}`}
        </code>
        <span className="ax-grow" />
        <Button
          size="small"
          variant="secondary"
          onClick={() => copy(text, "SQL")}
        >
          <Glyph name="copy" size={13} />
          Copy
        </Button>
      </div>
      <Source name="model.sql" text={text} />
    </>
  );
}

function Overview({
  item,
  onTab,
}: {
  item: Resource;
  onTab: (tab: string) => void;
}) {
  const [label, tone] = stateOf(item);
  const result = latest.get(item.key);
  const check = freshnessByKey.get(item.key);
  const failedParent =
    result?.result.status === "skipped"
      ? [...reach([item.key], "up")].find(
          (key) => latest.get(key)?.result.status === "error",
        )
      : undefined;
  const exposures = [...reach([item.key], "down")].filter((key) =>
    key.startsWith("exposure."),
  );
  return (
    <>
      {result?.result.status === "error" ? (
        <section className="db-error">
          <strong>The last run failed {stamp(result.run.started)}</strong>
          <pre>{result.result.message}</pre>
          <Button
            size="small"
            variant="secondary"
            onClick={() => go(runPath(result.run.id))}
          >
            Open run
          </Button>
        </section>
      ) : null}
      {failedParent ? (
        <p className="db-note">
          <Glyph name="alert" size={14} />
          Skipped because{" "}
          <button
            type="button"
            className="ax-link"
            onClick={() => go(resourcePath(failedParent))}
          >
            {resourceByKey.get(failedParent)?.name}
          </button>{" "}
          upstream failed.
        </p>
      ) : null}
      <div className="db-facts">
        <article>
          <small>{item.type === "source" ? "Freshness" : "Last result"}</small>
          <Pill tone={tone} label={label} />
          <p>
            {check
              ? `Data loaded ${check.loadedAt ? stamp(check.loadedAt) : "never"}. Warns after ${check.warnHours} h, errors after ${check.errorHours} h.`
              : result
                ? `${stampSeconds(result.run.started)}${result.result.rows ? ` · ${result.result.rows.toLocaleString("en")} rows` : ""}`
                : ""}
          </p>
        </article>
        {item.columns.length ? (
          <article>
            <small>Tests</small>
            <TestCount resource={item.key} />
            <p>
              <button
                type="button"
                className="ax-link"
                onClick={() => onTab("Columns")}
              >
                {testsOf(item.key).length} defined
              </button>
            </p>
          </article>
        ) : null}
        <article>
          <small>Used by</small>
          <strong>{(downstream.get(item.key) ?? []).length} directly</strong>
          <p>
            {reach([item.key], "down").size} in total
            {exposures.length
              ? `, including ${exposures.length} exposure${exposures.length === 1 ? "" : "s"}`
              : ""}
          </p>
        </article>
      </div>
      <div className="ax-split">
        <Panel title="Definition">
          <dl className="db-dl">
            {item.database ? (
              <div>
                <dt>Relation</dt>
                <dd>
                  <code>
                    {item.database}.{item.schema.toUpperCase()}.
                    {item.name.split(".").at(-1)?.toUpperCase()}
                  </code>
                </dd>
              </div>
            ) : null}
            {item.materialized ? (
              <div>
                <dt>Materialized</dt>
                <dd>{item.materialized}</dd>
              </div>
            ) : null}
            <div>
              <dt>File</dt>
              <dd>
                <code>{item.path}</code>
              </dd>
            </div>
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
                      onClick={() => go(`/catalog?tag=${tag}`)}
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
            {(exposures.length ? exposures : item.deps).map((key) => {
              const other = resourceByKey.get(key) as Resource;
              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => go(resourcePath(key))}
                >
                  <ResourceMark item={other} size={20} />
                  {other.name}
                </button>
              );
            })}
            {(exposures.length ? exposures : item.deps).length ? null : (
              <small>Nothing</small>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}

function History({ item }: { item: Resource }) {
  const found = historyOf(item.key, 30);
  const points: Point[] = [...found].reverse().map(({ run, result }) => ({
    id: run.id,
    at: run.started,
    values: { seconds: result.seconds, rows: result.rows ?? 0 },
    to: runPath(run.id),
    note: `${resultState(result.status)[0]} · run ${run.id}`,
  }));
  const rows = found.some(({ result }) => result.rows);
  const seconds = {
    id: "seconds",
    label: "Duration",
    show: (value: number) => `${value.toFixed(1)}s`,
  };
  return found.length ? (
    <>
      <Plot
        title={`Last ${found.length} runs`}
        points={points}
        series={
          rows
            ? [
                seconds,
                {
                  id: "rows",
                  label: "Rows",
                  show: (value) => value.toLocaleString("en"),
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
          {found.map(({ run, result }) => (
            <button
              type="button"
              className="ax-tr"
              key={run.id}
              onClick={() => go(runPath(run.id))}
            >
              <i
                className="ax-dot"
                data-state={resultState(result.status)[1]}
              />
              <span>{stampSeconds(run.started)}</span>
              <span>{resultState(result.status)[0]}</span>
              <span>{result.seconds.toFixed(1)}s</span>
              <code>{run.id}</code>
            </button>
          ))}
        </div>
      </Panel>
    </>
  ) : (
    <p className="ax-empty">No run in the history built this.</p>
  );
}

export function ResourcePage({
  item,
  query,
}: {
  item: Resource;
  query: URLSearchParams;
}) {
  const code = codeOf(item);
  const runnable =
    item.type === "model" || item.type === "seed" || item.type === "snapshot";
  const tabs = [
    "Overview",
    ...(item.columns.length ? ["Columns"] : []),
    ...(code ? ["Code"] : []),
    "Lineage",
    ...(runnable && item.materialized !== "ephemeral" ? ["Runs"] : []),
  ];
  const wanted = query.get("tab") ?? "";
  const [tab, setTab] = useState(tabs.includes(wanted) ? wanted : "Overview");
  const [dialog, setDialog] = useState<string>();
  const selector = item.type === "source" ? `source:${item.name}+` : item.name;
  const around = [
    item.key,
    ...reach([item.key], "up"),
    ...reach([item.key], "down"),
  ].map((key) => resourceByKey.get(key) as Resource);
  return (
    <>
      <Header
        art="assets"
        title={item.name}
        crumbs={[
          ["Catalog", "/catalog"],
          [item.group, `/catalog?type=${item.type}`],
        ]}
        subtitle={item.description}
        meta={
          <>
            <Pill tone={stateOf(item)[1]} label={stateOf(item)[0]} />
            <span className="db-type-chip">
              <ResourceMark item={item} size={20} />
              {types[item.type][0]}
              {item.materialized ? ` · ${item.materialized}` : ""}
            </span>
            {runnable ? <NodeStrip node={item.key} /> : null}
          </>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => go(`/docs/${item.key}`)}>
              <Glyph name="external" />
              Open in Docs
            </Button>
            <Button
              variant="secondary"
              onClick={() => copy(selector, "Selector")}
            >
              <Glyph name="copy" />
              Copy selector
            </Button>
            {mode === "push" || item.type === "exposure" ? null : (
              <Button
                onClick={() =>
                  setDialog(item.type === "source" ? selector : `${selector}+`)
                }
              >
                <Glyph name="play" />
                Run with downstream
              </Button>
            )}
          </>
        }
      />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "Overview" ? <Overview item={item} onTab={setTab} /> : null}
      {tab === "Columns" ? <Columns item={item} /> : null}
      {tab === "Code" ? <Code item={item} /> : null}
      {tab === "Lineage" ? (
        <Lineage
          items={around}
          stateKey={`dbt:resource:${item.key}`}
          openAll
          focusKey={item.key}
        />
      ) : null}
      {tab === "Runs" ? <History item={item} /> : null}
      {dialog === undefined ? null : (
        <RunDialog selection={dialog} onClose={() => setDialog(undefined)} />
      )}
    </>
  );
}
