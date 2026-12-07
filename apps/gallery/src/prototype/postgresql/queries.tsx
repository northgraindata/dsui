/*
 * What runs now, who waits for whom, and what has cost most. PostgreSQL keeps
 * no record of single finished runs, only totals per statement.
 */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { count, millis } from "../shared/format";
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
import { CodePanel } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { Dot, oneLine, Pill, Tiles } from "../shared/records";
import { RowControls } from "../shared/row";
import { stamp, stampSeconds } from "../shared/time";
import { go, Panel } from "../shared/ui";
import { access } from "./access";
import {
  blocked,
  type Session,
  type Statement,
  sessionByPid,
  sessions,
  statements,
  statsSince,
  waitingOn,
} from "./activity";
import { Maintenance } from "./maintenance";
import {
  Header,
  minutesSince,
  SessionActions,
  sessionPath,
  sqlPath,
} from "./parts";

const HIDDEN = "Statement hidden from this role";

function stateOf(item: Session): [tone: string, label: string] {
  if (item.blockedBy.length) return ["failed", "Waiting for a lock"];
  if (item.state === "idle in transaction")
    return blocked.some((other) => other.blockedBy.includes(item.pid))
      ? ["failed", "Idle in transaction"]
      : ["up_for_retry", "Idle in transaction"];
  return item.state === "active" ? ["running", "Active"] : ["none", "Idle"];
}

/** Why a session is where it is, in one line. */
function waits(item: Session) {
  if (item.blockedBy.length)
    return `Blocked by PID ${item.blockedBy.join(", ")}`;
  const holding = waitingOn(item.pid).length;
  if (holding) return `${holding} sessions wait behind it`;
  return item.wait && item.state === "active" ? item.wait.join(": ") : "";
}

/** Who blocks comes first, then who waits, then the latest to start. */
const rank = (item: Session) => {
  if (!item.blockedBy.length && waitingOn(item.pid).length) return 0;
  return item.blockedBy.length ? 1 : 2;
};

const sessionFields: Field<Session>[] = [
  {
    id: "dot",
    width: "8px",
    cell: (item) => {
      const [tone, label] = stateOf(item);
      return <Dot tone={tone} label={label} />;
    },
  },
  {
    id: "query",
    header: "Statement",
    width: "minmax(260px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <code>{oneLine(item.query) || HIDDEN}</code>
        <small>
          PID {item.pid} · {item.application} · {item.user} · {item.database}
        </small>
      </span>
    ),
  },
  {
    id: "state",
    header: "State",
    width: "190px",
    cell: (item) => (
      <span className="rx-two">
        <span>{stateOf(item)[1]}</span>
        {waits(item) ? (
          item.blockedBy.length ? (
            <em>{waits(item)}</em>
          ) : (
            <small>{waits(item)}</small>
          )
        ) : null}
      </span>
    ),
  },
  {
    id: "for",
    header: "Running for",
    width: "90px",
    cell: (item) => millis(minutesSince(item.queryStart) * 1000),
  },
  {
    id: "actions",
    width: "72px",
    cell: (item) => (
      <RowControls>
        <SessionActions item={item} iconOnly />
      </RowControls>
    ),
  },
];

function Hidden() {
  return access === "limited" ? (
    <p className="pg-note">
      <Glyph name="alert" size={14} />
      This role cannot read other sessions' statements. Grant it{" "}
      <code>pg_monitor</code> to see them.
    </p>
  ) : null;
}

function Running() {
  const [filters, setFilters] = useRemembered("pg:running", {
    state: "busy",
    database: "",
    text: "",
  });
  const rows = sessions
    .filter(
      (item) =>
        (filters.state === "all" ||
          (filters.state === "busy"
            ? item.state !== "idle"
            : item.state === filters.state)) &&
        (!filters.database || item.database === filters.database) &&
        `${item.pid} ${item.application} ${item.user} ${item.query}`
          .toLowerCase()
          .includes(filters.text.toLowerCase()),
    )
    .sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      // In a lock queue the longest wait is nearest its cause; else latest first.
      const newer = Number(b.queryStart) - Number(a.queryStart);
      return rank(a) < 2 ? -newer : newer;
    });
  const { visible, pager } = usePages(
    "pg:running",
    rows,
    JSON.stringify(filters),
  );
  return (
    <>
      <Hidden />
      <Toolbar>
        <Search
          label="Search statement, PID or application"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="All databases"
          value={filters.database}
          options={unique(sessions.map((item) => item.database))}
          onChange={(database) => setFilters({ ...filters, database })}
        />
        <span className="ax-grow" />
        <Segments
          label="Sessions"
          value={filters.state}
          onChange={(state) => setFilters({ ...filters, state })}
          options={[
            { value: "busy", label: "Busy" },
            { value: "idle", label: "Idle" },
            { value: "all", label: "All" },
          ]}
        />
      </Toolbar>
      <Panel flush>
        <RecordTable
          className="pg-sessions"
          items={visible}
          fields={sessionFields}
          keyOf={(item) => String(item.pid)}
          to={(item) => sessionPath(item.pid)}
          minWidth={780}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => setFilters({ state: "all", database: "", text: "" })}
          />
        )}
      </Panel>
      <Maintenance />
    </>
  );
}

/** Statement means are often under a millisecond. */
const mean = (item: Statement) => {
  const ms = item.totalMs / item.calls;
  return ms < 1 ? `${ms.toFixed(2)} ms` : millis(ms);
};

const hitShare = (item: Statement) =>
  item.hit / Math.max(1, item.hit + item.read);

const orders: Record<string, [string, (item: Statement) => number]> = {
  total: ["Total time", (item) => item.totalMs],
  mean: ["Mean time", (item) => item.totalMs / item.calls],
  calls: ["Calls", (item) => item.calls],
  temp: ["Temp written", (item) => item.temp],
};

const statementFields: Field<Statement>[] = [
  {
    id: "query",
    header: "Statement",
    width: "minmax(260px, 1fr)",
    cell: (item) => <code>{item.query}</code>,
  },
  {
    id: "calls",
    header: "Calls",
    width: "76px",
    cell: (item) => count(item.calls),
  },
  {
    id: "total",
    header: "Total time",
    width: "92px",
    cell: (item) => millis(item.totalMs),
  },
  {
    id: "mean",
    header: "Mean",
    width: "76px",
    cell: mean,
  },
  {
    id: "hit",
    header: "Cache hit",
    width: "80px",
    cell: (item) => (
      <span className={hitShare(item) < 0.9 ? "rx-bad" : undefined}>
        {(hitShare(item) * 100).toFixed(1)}%
      </span>
    ),
  },
  {
    id: "temp",
    header: "Temp",
    width: "76px",
    cell: (item) =>
      item.temp ? `${Math.round(item.temp / 1024 ** 3)} GiB` : "-",
  },
];

function NoStatements() {
  const reason =
    access === "limited"
      ? "This role sees the totals, but not which statement each belongs to. Grant it pg_monitor."
      : "The server has to load pg_stat_statements, which needs a restart, and the database has to create the extension.";
  return (
    <Panel>
      <div className="pg-empty">
        <h2>
          {access === "limited"
            ? "Statements are hidden from this role"
            : "Statement totals are not collected"}
        </h2>
        <p>{reason}</p>
        {access === "limited" ? null : (
          <code>
            shared_preload_libraries = 'pg_stat_statements'
            {"\n"}CREATE EXTENSION pg_stat_statements;
          </code>
        )}
      </div>
    </Panel>
  );
}

function Statements() {
  const [filters, setFilters] = useRemembered("pg:statements", {
    text: "",
    sort: "total",
  });
  const order = orders[filters.sort]?.[1] ?? (() => 0);
  const rows = statements
    .filter((item) =>
      item.query.toLowerCase().includes(filters.text.toLowerCase()),
    )
    .sort((a, b) => order(b) - order(a));
  const { visible, pager } = usePages(
    "pg:statements",
    rows,
    JSON.stringify(filters),
  );
  if (access !== "monitor") return <NoStatements />;
  return (
    <>
      <Toolbar>
        <Search
          label="Search statements"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <span className="ax-grow" />
        <Segments
          label="Sort by"
          value={filters.sort}
          onChange={(sort) => setFilters({ ...filters, sort })}
          options={Object.entries(orders).map(([value, [label]]) => ({
            value,
            label,
          }))}
        />
      </Toolbar>
      <Panel title={`Totals since ${stamp(statsSince)}`} flush>
        <RecordTable
          className="pg-statements"
          items={visible}
          fields={statementFields}
          keyOf={(item) => item.id}
          to={(item) => `/queries/statements/${item.id}`}
          minWidth={760}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => setFilters({ ...filters, text: "" })}
          />
        )}
      </Panel>
    </>
  );
}

export function Queries({ query }: { query: URLSearchParams }) {
  const [show, setShow] = useState(
    query.get("show") === "statements" ? "statements" : "running",
  );
  return (
    <>
      <Header art="performance" title="Queries" />
      <Toolbar>
        <Segments
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            {
              value: "running",
              label: "Running",
              tone: blocked.length ? "failed" : "running",
              count: sessions.filter((item) => item.state !== "idle").length,
            },
            { value: "statements", label: "Statements" },
          ]}
        />
      </Toolbar>
      {show === "running" ? <Running /> : <Statements />}
    </>
  );
}

function OpenInSql({ sql }: { sql: string }) {
  return (
    <Button variant="secondary" size="small" onClick={() => go(sqlPath(sql))}>
      Open in SQL
    </Button>
  );
}

/** Who this session waits for, and who waits for it, as one chain. */
function Chain({ item }: { item: Session }) {
  const above = item.blockedBy
    .map((pid) => sessionByPid.get(pid))
    .filter((other): other is Session => Boolean(other));
  const below = waitingOn(item.pid);
  if (!above.length && !below.length) return null;
  const step = (other: Session, role: string) => (
    <li key={other.pid} data-current={other.pid === item.pid}>
      <button type="button" onClick={() => go(sessionPath(other.pid))}>
        <small>{role}</small>
        <strong>
          PID {other.pid} · {other.application}
        </strong>
        <code>{oneLine(other.query) || HIDDEN}</code>
      </button>
    </li>
  );
  return (
    <Panel title="Lock chain">
      <ol className="pg-chain">
        {[...above]
          .reverse()
          .map((other) => step(other, "Holds what this waits for"))}
        {step(item, "This session")}
        {below.map((other) => step(other, "Waits behind it"))}
      </ol>
    </Panel>
  );
}

export function SessionPage({ item }: { item: Session }) {
  const [tone, label] = stateOf(item);
  return (
    <>
      <Header
        art="performance"
        title={`PID ${item.pid} · ${item.application}`}
        crumbs={[["Queries", "/queries"]]}
        meta={
          <>
            <Pill tone={tone} label={label} />
            <span>
              {item.user} on {item.database}
            </span>
            <span>{item.client}</span>
          </>
        }
        actions={<SessionActions item={item} />}
      />
      <Tiles
        items={[
          ...(item.transactionStart
            ? [
                {
                  label: "In its transaction",
                  value: millis(minutesSince(item.transactionStart) * 1000),
                  note: `since ${stampSeconds(item.transactionStart)}`,
                },
              ]
            : []),
          {
            label:
              item.state === "active" ? "Statement running" : "Last statement",
            value: millis(minutesSince(item.queryStart) * 1000),
            note: `started ${stampSeconds(item.queryStart)}`,
          },
          ...(item.wait
            ? [
                {
                  label: "Waiting on",
                  value: item.wait[1],
                  note: item.wait[0],
                },
              ]
            : []),
        ]}
      />
      <Chain item={item} />
      {item.query ? (
        <CodePanel
          title={
            item.state === "active" ? "Statement" : "Last statement it ran"
          }
          what="Statement"
          text={item.query}
        >
          <OpenInSql sql={item.query} />
        </CodePanel>
      ) : (
        <Hidden />
      )}
    </>
  );
}

export function StatementPage({ item }: { item: Statement }) {
  return (
    <>
      <Header
        art="performance"
        title="Statement"
        crumbs={[["Queries", "/queries?show=statements"]]}
        meta={<span>Totals since {stamp(statsSince)}</span>}
      />
      <Tiles
        items={[
          { label: "Calls", value: item.calls.toLocaleString("en") },
          {
            label: "Total time",
            value: millis(item.totalMs),
            note: `${mean(item)} each`,
          },
          { label: "Rows", value: count(item.rows) },
          {
            label: "Cache hit",
            value: `${(hitShare(item) * 100).toFixed(1)}%`,
          },
          {
            label: "Temp written",
            value: item.temp
              ? `${Math.round(item.temp / 1024 ** 3)} GiB`
              : "None",
          },
        ]}
      />
      <CodePanel title="Statement" what="Statement" text={item.query}>
        <OpenInSql sql={item.query} />
      </CodePanel>
    </>
  );
}
