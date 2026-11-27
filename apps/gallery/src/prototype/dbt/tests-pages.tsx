/* Whether the data can be trusted: every test, and one test's failure. */
import { Button } from "@northgraindata/dsui-ui";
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
import { Source } from "../shared/source";
import { stamp, stampSeconds } from "../shared/time";
import { go, IconButton, Panel } from "../shared/ui";
import { mode } from "./mode";
import {
  copy,
  Header,
  NodeStrip,
  Pill,
  ResourceMark,
  resourcePath,
  runPath,
  testPath,
} from "./parts";
import { type DataTest, resourceByKey, tests } from "./project";
import { RunDialog } from "./run-dialog";
import { historyOf, latest } from "./runs";
import { type TestStatus, testStates } from "./states";

const statusOf = (test: DataTest) =>
  latest.get(test.key)?.result.status as TestStatus | undefined;

const views: Record<string, (status: TestStatus | undefined) => boolean> = {
  all: () => true,
  fail: (status) => status === "fail" || status === "error",
  warn: (status) => status === "warn",
  skipped: (status) => status === "skipped",
  pass: (status) => status === "pass",
  none: (status) => !status,
};

const rank = (status: TestStatus | undefined) =>
  ["error", "fail", "warn", "skipped", undefined, "pass"].indexOf(status);

const kindNames: Record<DataTest["kind"], string> = {
  unique: "unique",
  not_null: "not_null",
  relationships: "relationships",
  accepted_values: "accepted_values",
  singular: "Singular",
};

export function Tests({ query }: { query: URLSearchParams }) {
  const wanted = query.get("state") ?? "";
  const [filters, setFilters] = useRemembered(`dbt:tests:${wanted}`, {
    state: wanted in views ? wanted : "all",
    search: "",
    kind: "",
    severity: "",
    group: "",
  });
  const [dialog, setDialog] = useState<string>();
  const matching = tests.filter((test) => {
    const resource = resourceByKey.get(test.resource);
    return (
      `${test.name} ${resource?.name}`.includes(
        filters.search.toLowerCase().trim(),
      ) &&
      (!filters.kind || test.kind === filters.kind) &&
      (!filters.severity || test.severity === filters.severity) &&
      (!filters.group || resource?.group === filters.group)
    );
  });
  const rows = matching
    .filter((test) => views[filters.state]?.(statusOf(test)))
    .sort(
      (a, b) =>
        rank(statusOf(a)) - rank(statusOf(b)) || a.name.localeCompare(b.name),
    );
  const { visible, pager } = usePages(
    "dbt:tests",
    rows,
    JSON.stringify(filters),
  );
  const change = (next: Partial<typeof filters>) =>
    setFilters({ ...filters, ...next });
  const segment = (value: string, label: string, tone?: string) => ({
    value,
    label,
    tone,
    count: matching.filter((test) => views[value]?.(statusOf(test))).length,
  });
  return (
    <>
      <Header art="checks" title="Tests" />
      <Toolbar>
        <Segments
          label="Result"
          value={filters.state}
          onChange={(state) => change({ state })}
          options={[
            segment("all", "All"),
            segment("fail", "Failed", "failed"),
            segment("warn", "Warned", "up_for_retry"),
            segment("skipped", "Skipped", "skipped"),
            segment("pass", "Passed", "success"),
            segment("none", "Not run", "none"),
          ]}
        />
      </Toolbar>
      <Toolbar>
        <Search
          label="Search test or model"
          value={filters.search}
          onChange={(search) => change({ search })}
        />
        <Choice
          all="All test types"
          value={filters.kind}
          options={unique(tests.map((test) => test.kind))}
          names={kindNames}
          onChange={(kind) => change({ kind })}
        />
        <Choice
          all="Any severity"
          value={filters.severity}
          options={["error", "warn"]}
          names={{ error: "Error", warn: "Warning" }}
          onChange={(severity) => change({ severity })}
        />
        <Choice
          all="All folders"
          value={filters.group}
          options={unique(
            tests.map((test) => resourceByKey.get(test.resource)?.group ?? ""),
          )}
          onChange={(group) => change({ group })}
        />
      </Toolbar>
      <Panel flush>
        <div className="ax-table db-test-table" data-dsui-scroll>
          <div className="ax-thead">
            <span />
            <span>Test</span>
            <span>On</span>
            <span>Severity</span>
            <span>Recent results</span>
            <span>Last run</span>
            <span />
          </div>
          {visible.map((test) => {
            const status = statusOf(test);
            const [label, tone] = status
              ? testStates[status]
              : ["Not run", "none"];
            const found = latest.get(test.key);
            const resource = resourceByKey.get(test.resource);
            return (
              <Row
                key={test.key}
                to={testPath(test.key)}
                label={`${test.name}, ${label}`}
              >
                <i
                  className="ax-dot"
                  data-state={tone}
                  role="img"
                  aria-label={label}
                />
                <span className="db-two">
                  <strong title={test.name}>
                    {test.kind === "singular"
                      ? test.name
                      : `${test.kind} · ${test.column}`}
                  </strong>
                  <small title={found?.result.message}>
                    {found?.result.failures ? found.result.message : label}
                  </small>
                </span>
                <span className="db-name">
                  {resource ? <ResourceMark item={resource} size={20} /> : null}
                  <span title={resource?.name}>{resource?.name}</span>
                </span>
                <span>
                  <b className="ax-chip-tag">
                    {test.severity === "error" ? "Error" : "Warning"}
                  </b>
                </span>
                <NodeStrip node={test.key} />
                <span>{found ? stamp(found.run.started) : "—"}</span>
                <RowControls>
                  {mode === "push" ? null : (
                    <IconButton
                      icon="play"
                      label={`Run ${test.name}`}
                      onClick={() => setDialog(test.name)}
                    />
                  )}
                </RowControls>
              </Row>
            );
          })}
        </div>
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() =>
              change({
                state: "all",
                search: "",
                kind: "",
                severity: "",
                group: "",
              })
            }
          />
        )}
      </Panel>
      {dialog === undefined ? null : (
        <RunDialog selection={dialog} onClose={() => setDialog(undefined)} />
      )}
    </>
  );
}

/** The query that returns the rows a test counts. */
function testSql(test: DataTest) {
  const resource = resourceByKey.get(test.resource);
  const relation = `ANALYTICS.${resource?.schema.toUpperCase()}.${resource?.name.toUpperCase()}`;
  if (test.kind === "unique")
    return `select ${test.column}, count(*) as n_records\nfrom ${relation}\nwhere ${test.column} is not null\ngroup by ${test.column}\nhaving count(*) > 1\n`;
  if (test.kind === "not_null")
    return `select *\nfrom ${relation}\nwhere ${test.column} is null\n`;
  if (test.kind === "relationships")
    return `select child.${test.column}\nfrom ${relation} as child\nleft join ANALYTICS.MARTS_CORE.DIM_ACCOUNTS as parent\n    on child.${test.column} = parent.account_id\nwhere child.${test.column} is not null\n    and parent.account_id is null\n`;
  if (test.kind === "accepted_values")
    return `select ${test.column}, count(*) as n_records\nfrom ${relation}\nwhere ${test.column} not in ('open', 'paid', 'void')\ngroup by ${test.column}\n`;
  return `select *\nfrom ${relation}\nwhere amount < 0\n`;
}

export function TestPage({ test }: { test: DataTest }) {
  const found = latest.get(test.key);
  const status = statusOf(test);
  const [label, tone] = status ? testStates[status] : ["Not run", "none"];
  const resource = resourceByKey.get(test.resource);
  const [dialog, setDialog] = useState(false);
  const sql = testSql(test);
  const history = historyOf(test.key, 20);
  return (
    <>
      <Header
        art="checks"
        title={test.name}
        crumbs={[["Tests", "/tests"]]}
        meta={
          <>
            <Pill tone={tone} label={label} />
            <button
              type="button"
              className="ax-link"
              onClick={() => go(resourcePath(test.resource))}
            >
              {resource?.name}
              {test.column ? `.${test.column}` : ""}
            </button>
            <span>
              Severity: {test.severity === "error" ? "error" : "warning"}
            </span>
            <span>{test.path}</span>
          </>
        }
        actions={
          mode === "push" ? null : (
            <Button onClick={() => setDialog(true)}>
              <Glyph name="play" />
              Run test
            </Button>
          )
        }
      />
      {found && found.result.status !== "pass" ? (
        <section className="db-error" data-tone={tone}>
          <strong>
            {found.result.failures
              ? `${found.result.failures.toLocaleString("en")} failing row${found.result.failures === 1 ? "" : "s"}`
              : label}
          </strong>
          <pre>{found.result.message}</pre>
          <Button
            size="small"
            variant="secondary"
            onClick={() => go(runPath(found.run.id))}
          >
            Open run
          </Button>
        </section>
      ) : null}
      <Panel
        title="Find the failing rows"
        aside={
          <Button
            size="small"
            variant="secondary"
            onClick={() => copy(sql, "SQL")}
          >
            <Glyph name="copy" size={13} />
            Copy SQL
          </Button>
        }
      >
        <Source name="test.sql" text={sql} />
      </Panel>
      <Panel title="History" flush>
        <div className="ax-table db-history-table" data-dsui-scroll>
          <div className="ax-thead">
            <span />
            <span>Started</span>
            <span>Result</span>
            <span>Failing rows</span>
            <span>Run</span>
          </div>
          {history.map(({ run, result }) => {
            const [state, stateTone] = testStates[result.status as TestStatus];
            return (
              <button
                type="button"
                className="ax-tr"
                key={run.id}
                onClick={() => go(runPath(run.id))}
              >
                <i className="ax-dot" data-state={stateTone} />
                <span>{stampSeconds(run.started)}</span>
                <span>{state}</span>
                <span>
                  {result.status === "skipped" ? "—" : (result.failures ?? 0)}
                </span>
                <code>{run.id}</code>
              </button>
            );
          })}
        </div>
        {history.length ? null : (
          <p className="ax-empty">No run in the history ran this test.</p>
        )}
      </Panel>
      {dialog ? (
        <RunDialog selection={test.name} onClose={() => setDialog(false)} />
      ) : null}
    </>
  );
}
