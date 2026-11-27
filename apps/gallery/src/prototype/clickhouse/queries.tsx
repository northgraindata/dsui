/* What runs now, what costs most, what fails and what ran. */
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
import { Row } from "../shared/row";
import { Source } from "../shared/source";
import { stamp, stampSeconds } from "../shared/time";
import { go, Panel } from "../shared/ui";
import {
  type Execution,
  errorTotals,
  executions,
  type Pattern,
  patternByHash,
  patterns,
  processes,
} from "./activity";
import { tableByKey } from "./catalog";
import { bytes, count, millis } from "./format";
import { mutationPath, tablePath } from "./issues";
import { mutationOf } from "./links";
import {
  Bar,
  copy,
  Executions,
  Granules,
  Header,
  oneLine,
  Pill,
  sqlPath,
  Tiles,
} from "./parts";
import { ProfileView } from "./profile";
import { profileOf } from "./profile-data";
import { RunningQueries } from "./running";

const patternPath = (hash: string) => `/queries/patterns/${hash}`;

const sorts: Record<string, [string, (item: Pattern) => number]> = {
  total: ["Total time", (item) => item.runs * item.p50],
  p95: ["p95", (item) => item.p95],
  read: ["Data read", (item) => item.readBytes * item.runs],
  memory: ["Peak memory", (item) => item.memory],
};

function PatternList() {
  const [filters, setFilters] = useRemembered("ck:patterns", {
    text: "",
    user: "",
    kind: "",
    sort: "total",
  });
  const order = sorts[filters.sort]?.[1] ?? (() => 0);
  const rows = patterns
    .filter(
      (item) =>
        (!filters.user || item.user === filters.user) &&
        (!filters.kind || item.kind === filters.kind) &&
        item.sample.toLowerCase().includes(filters.text.toLowerCase()),
    )
    .sort((a, b) => order(b) - order(a));
  const { visible, pager } = usePages(
    "ck:patterns",
    rows,
    JSON.stringify(filters),
  );
  return (
    <>
      <Toolbar>
        <Search
          label="Search query text"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Any user"
          value={filters.user}
          options={unique(patterns.map((item) => item.user))}
          onChange={(user) => setFilters({ ...filters, user })}
        />
        <Choice
          all="Any kind"
          value={filters.kind}
          options={unique(patterns.map((item) => item.kind))}
          onChange={(kind) => setFilters({ ...filters, kind })}
        />
        <span className="ax-grow" />
        <Segments
          label="Sort by"
          value={filters.sort}
          onChange={(sort) => setFilters({ ...filters, sort })}
          options={Object.entries(sorts).map(([value, [label]]) => ({
            value,
            label,
          }))}
        />
      </Toolbar>
      <Panel flush>
        <div className="ax-table ck-patterns" data-dsui-scroll>
          <div className="ax-thead">
            <span>Query, last 24 hours</span>
            <span>Runs</span>
            <span>p50</span>
            <span>p95</span>
            <span>
              {filters.sort === "memory"
                ? "Peak memory"
                : filters.sort === "read"
                  ? "Read in total"
                  : "Total time"}
            </span>
            <span>Index use</span>
          </div>
          {visible.map((item) => (
            <Row key={item.hash} to={patternPath(item.hash)}>
              <span className="ck-two">
                <code>{oneLine(item.sample)}</code>
                <small>
                  {item.user} · {item.tables.join(", ")}
                </small>
              </span>
              <span className="ck-two">
                <span>{count(item.runs)}</span>
                {item.failed ? <em>{count(item.failed)} failed</em> : null}
              </span>
              <span>{millis(item.p50)}</span>
              <span>{millis(item.p95)}</span>
              <span>
                {filters.sort === "memory"
                  ? bytes(item.memory)
                  : filters.sort === "read"
                    ? bytes(item.readBytes * item.runs)
                    : millis(item.runs * item.p50)}
              </span>
              <Granules marks={item.marks} />
            </Row>
          ))}
        </div>
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() =>
              setFilters({ ...filters, text: "", user: "", kind: "" })
            }
          />
        )}
      </Panel>
    </>
  );
}

function EachRun({ failed, code }: { failed: boolean; code: string }) {
  const [stored, setStored] = useRemembered("ck:history", {
    text: "",
    user: "",
    code: "",
  });
  // An error picked from the list narrows the runs until a filter changes here.
  const [handed, setHanded] = useState(
    code ? { text: "", user: "", code } : undefined,
  );
  const filters = handed ?? stored;
  const setFilters = (next: typeof stored) => {
    setHanded(undefined);
    setStored(next);
  };
  const errored = executions.filter((item) => item.error);
  const rows = executions.filter(
    (item) =>
      (!failed || item.error) &&
      (!filters.user || item.user === filters.user) &&
      (!failed || !filters.code || String(item.error?.code) === filters.code) &&
      `${item.id} ${patternByHash.get(item.hash)?.sample}`
        .toLowerCase()
        .includes(filters.text.toLowerCase()),
  );
  const { visible, pager } = usePages(
    "ck:history",
    rows,
    JSON.stringify([failed, filters]),
  );
  return (
    <>
      <Toolbar>
        <Search
          label="Search query text or ID"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Any user"
          value={filters.user}
          options={unique(executions.map((item) => item.user))}
          onChange={(user) => setFilters({ ...filters, user })}
        />
        {failed ? (
          <Choice
            all="Any error"
            value={filters.code}
            options={unique(errored.map((item) => String(item.error?.code)))}
            names={Object.fromEntries(
              errored.map((item) => [
                String(item.error?.code),
                item.error?.name ?? "",
              ]),
            )}
            onChange={(next) => setFilters({ ...filters, code: next })}
          />
        ) : null}
      </Toolbar>
      <Panel flush>
        <Executions items={visible} />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => setFilters({ text: "", user: "", code: "" })}
          />
        )}
      </Panel>
    </>
  );
}

function Failures() {
  if (!errorTotals.length)
    return (
      <Panel>
        <p className="ax-muted">No query failed in the last 24 hours.</p>
      </Panel>
    );
  const most = Math.max(...errorTotals.map((item) => item.count));
  return (
    <Panel flush>
      <div className="ax-table ck-errors" data-dsui-scroll>
        <div className="ax-thead">
          <span>Error, last 24 hours</span>
          <span>Times</span>
          <span>Last</span>
          <span />
        </div>
        {errorTotals.map((item) => (
          <Row
            key={item.code}
            to={`/queries?show=failed&view=runs&code=${item.code}`}
            label={`${item.name}, ${item.count} times`}
          >
            <span className="ck-two">
              <strong>
                <code>{item.name}</code> <small>code {item.code}</small>
              </strong>
              <small className="ck-message">{item.message}</small>
            </span>
            <span className="ck-two">
              <span>{item.count.toLocaleString("en")}</span>
              <Bar
                share={item.count / most}
                tone="bad"
                label="Share of the most frequent"
              />
            </span>
            <span>{stamp(item.last)}</span>
            <Glyph name="right" size={13} />
          </Row>
        ))}
      </div>
    </Panel>
  );
}

export function Queries({ query }: { query: URLSearchParams }) {
  const wanted = query.get("show") ?? "";
  const [show, setShow] = useState(
    wanted === "running" || wanted === "failed" ? wanted : "all",
  );
  const [view, setView] = useState(
    query.get("view") === "grouped" ? "grouped" : "runs",
  );
  const code = query.get("code") ?? "";
  const failed = show === "failed";
  return (
    <>
      <Header art="performance" title="Queries" />
      <Toolbar>
        <Segments
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All" },
            {
              value: "running",
              label: "Running",
              tone: "running",
              count: processes.length,
            },
            { value: "failed", label: "Failed" },
          ]}
        />
        <span className="ax-grow" />
        {show === "running" ? null : (
          <Segments
            label="List"
            value={view}
            onChange={setView}
            options={[
              { value: "runs", label: "Each run" },
              { value: "grouped", label: "Grouped" },
            ]}
          />
        )}
      </Toolbar>
      {show === "running" ? <RunningQueries /> : null}
      {show !== "running" && view === "runs" ? (
        <EachRun key={code} failed={failed} code={code} />
      ) : null}
      {show === "all" && view === "grouped" ? <PatternList /> : null}
      {failed && view === "grouped" ? <Failures /> : null}
    </>
  );
}

function TableLinks({ keys }: { keys: string[] }) {
  return (
    <>
      {keys.map((key) => (
        <button
          type="button"
          key={key}
          className="ax-link"
          onClick={() => go(tablePath(key))}
        >
          {key}
        </button>
      ))}
    </>
  );
}

function QueryText({ sql }: { sql: string }) {
  return (
    <Panel
      title="Query"
      aside={
        <span className="ck-actions">
          <Button
            variant="ghost"
            size="small"
            onClick={() => copy(sql, "Query")}
          >
            <Glyph name="copy" size={13} />
            Copy
          </Button>
          <Button
            variant="secondary"
            size="small"
            onClick={() => go(sqlPath(sql))}
          >
            Open in SQL
          </Button>
        </span>
      }
      flush
    >
      <div className="ck-code">
        <Source name="query.sql" text={sql} />
      </div>
    </Panel>
  );
}

/** What the sorting key can narrow, beside what this query had to read. */
function IndexUse({ pattern }: { pattern: Pattern }) {
  const [selected, total] = pattern.marks;
  if (!total) return null;
  return (
    <Panel title="Index use">
      <div className="ck-index">
        <p>
          <strong>
            {selected.toLocaleString("en")} of {total.toLocaleString("en")}
          </strong>{" "}
          granules read in a typical run
        </p>
        <Granules marks={pattern.marks} />
        <dl>
          {pattern.tables.map((key) => {
            const table = tableByKey.get(key);
            return table?.orderBy ? (
              <div key={key}>
                <dt>Sorting key of {key}</dt>
                <dd>
                  <code>{table.orderBy}</code>
                </dd>
              </div>
            ) : null;
          })}
        </dl>
      </div>
    </Panel>
  );
}

export function PatternPage({ pattern }: { pattern: Pattern }) {
  const own = executions.filter((item) => item.hash === pattern.hash);
  const { visible, pager } = usePages(
    `ck:pattern:${pattern.hash}`,
    own,
    pattern.hash,
  );
  return (
    <>
      <Header
        art="performance"
        title={`${pattern.kind} on ${pattern.tables[0]}`}
        crumbs={[["Queries", "/queries?view=grouped"]]}
        meta={
          <>
            <span>{pattern.user}</span>
            <TableLinks keys={pattern.tables} />
          </>
        }
      />
      <Tiles
        items={[
          {
            label: "Runs, 24 h",
            value: count(pattern.runs),
            note: pattern.failed ? `${count(pattern.failed)} failed` : "",
          },
          {
            label: "p50 duration",
            value: millis(pattern.p50),
            note: `p95 ${millis(pattern.p95)}`,
          },
          {
            label: "Total time",
            value: millis(pattern.runs * pattern.p50),
          },
          {
            label: "Read per run",
            value: bytes(pattern.readBytes),
            note: `${count(pattern.readRows)} rows`,
          },
          { label: "Peak memory", value: bytes(pattern.memory) },
        ]}
      />
      <div className="ck-columns" data-wide="first">
        <QueryText sql={pattern.sample} />
        <IndexUse pattern={pattern} />
      </div>
      <Panel title="Runs" flush>
        <Executions items={visible} compact />
        {pager}
      </Panel>
    </>
  );
}

export function QueryPage({ item }: { item: Execution }) {
  const pattern = patternByHash.get(item.hash);
  if (!pattern) return null;
  const mutation = mutationOf(item);
  const profile =
    pattern.kind === "Select" && !item.error
      ? profileOf(pattern.sample, item)
      : undefined;
  return (
    <>
      <Header
        art="performance"
        title={<code className="ck-title">{item.id}</code>}
        crumbs={[["Queries", "/queries"]]}
        actions={
          mutation ? (
            <Button
              variant="secondary"
              onClick={() => go(mutationPath(mutation.id))}
            >
              <Glyph name="external" />
              Mutation it started
            </Button>
          ) : undefined
        }
        meta={
          <>
            <Pill
              tone={item.error ? "failed" : "success"}
              label={item.error ? item.error.name : "Succeeded"}
            />
            <span>{stampSeconds(item.at)}</span>
            <span>
              {item.user} · {item.client}
            </span>
            <TableLinks keys={pattern.tables} />
            {pattern.runs > 1 ? (
              <button
                type="button"
                className="ax-link"
                onClick={() => go(patternPath(item.hash))}
              >
                {count(pattern.runs)} runs like this
              </button>
            ) : null}
          </>
        }
      />
      {item.error ? (
        <pre className="ck-error" role="alert">
          Code: {item.error.code}. DB::Exception: {item.error.message} (
          {item.error.name})
        </pre>
      ) : null}
      <Tiles
        items={[
          { label: "Duration", value: millis(item.ms) },
          ...(pattern.kind === "Alter"
            ? []
            : [
                {
                  label: "Read",
                  value: bytes(item.readBytes),
                  note: `${count(item.readRows)} rows`,
                },
              ]),
          { label: "Peak memory", value: bytes(item.memory) },
          ...(pattern.kind === "Select" && !item.error
            ? [{ label: "Result", value: `${count(item.resultRows)} rows` }]
            : []),
        ]}
      />
      {profile ? (
        <>
          <QueryText sql={pattern.sample} />
          <Panel title="Profile">
            <ProfileView profile={profile} />
          </Panel>
        </>
      ) : (
        <div className="ck-columns" data-wide="first">
          <QueryText sql={pattern.sample} />
          <IndexUse pattern={pattern} />
        </div>
      )}
    </>
  );
}
