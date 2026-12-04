/* What ran, what failed and, on a server, what runs now. */
import { Button, ConfirmDialog, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { millis } from "../shared/format";
import {
  Empty,
  Search,
  Segments,
  Toolbar,
  usePages,
  useRemembered,
} from "../shared/list";
import { CodePanel } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { oneLine, Pill, Tiles } from "../shared/records";
import { stampSeconds } from "../shared/time";
import { go, Panel } from "../shared/ui";
import { connection } from "./access";
import {
  history,
  type Run,
  type Session,
  serverLog,
  sessions,
} from "./activity";
import { Header, sqlPath } from "./parts";
import { RunList } from "./run-list";

/** When a client sent a statement, and which one. */
const statementFields = <T extends { sql: string; connectionId: string }>(
  when: string,
  at: (item: T) => Date,
): Field<T>[] => [
  {
    id: "at",
    header: when,
    width: "130px",
    cell: (item) => <span className="rx-time">{stampSeconds(at(item))}</span>,
  },
  {
    id: "query",
    header: "Query",
    width: "minmax(260px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <code>{oneLine(item.sql)}</code>
        <small>Connection {item.connectionId}</small>
      </span>
    ),
  },
];

function Running() {
  if (!sessions.length)
    return (
      <Panel>
        <p className="ax-muted">Nothing is running on the server.</p>
      </Panel>
    );
  return (
    <Panel flush>
      <RecordTable
        className="dk-sessions"
        items={sessions}
        fields={[
          ...statementFields<Session>("Started", (item) => item.startedAt),
          {
            id: "state",
            header: "State",
            width: "80px",
            cell: (item) => item.state,
          },
        ]}
        keyOf={(item) => item.connectionId}
        to={(item) => sqlPath(item.sql)}
        label={(item) =>
          `Open the statement of connection ${item.connectionId} in SQL`
        }
        minWidth={620}
      />
    </Panel>
  );
}

function ServerLog() {
  const [on, setOn] = useRemembered("dk:server-log", false);
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState("");
  const rows = serverLog.filter((item) =>
    item.sql.toLowerCase().includes(text.toLowerCase()),
  );
  const { visible, pager } = usePages("dk:log", rows, text);
  if (!on)
    return (
      <Panel>
        <div className="dk-empty">
          <h2>The server is not logging its clients</h2>
          <p>
            With the Quack log on, the server records every statement each
            client sends.
          </p>
          <Button onClick={() => setAsking(true)}>Turn on logging</Button>
        </div>
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title="Turn on the server's Quack log?"
          description="This changes the server for everyone. It records the text of every client's statements, which may contain personal data or secrets."
          confirmLabel="Turn on logging"
          onConfirm={() => {
            setOn(true);
            notify.success("Logging is on (prototype)");
          }}
        />
      </Panel>
    );
  return (
    <>
      <Toolbar>
        <Search label="Search statements" value={text} onChange={setText} />
      </Toolbar>
      <Panel flush>
        <RecordTable
          className="dk-sessions"
          items={visible}
          fields={statementFields<(typeof serverLog)[number]>(
            "Sent",
            (item) => item.at,
          )}
          keyOf={(item) => item.key}
          to={(item) => sqlPath(item.sql)}
          label={() => "Open in SQL"}
          minWidth={620}
        />
        {rows.length ? pager : <Empty filtered onClear={() => setText("")} />}
      </Panel>
    </>
  );
}

function History({ failed }: { failed: boolean }) {
  const [text, setText] = useRemembered("dk:history", "");
  const rows = history.filter(
    (item) =>
      (!failed || item.error) &&
      item.sql.toLowerCase().includes(text.toLowerCase()),
  );
  const { visible, pager } = usePages(
    "dk:history",
    rows,
    JSON.stringify([failed, text]),
  );
  return (
    <>
      <Toolbar>
        <Search label="Search query text" value={text} onChange={setText} />
      </Toolbar>
      <Panel flush>
        <RunList items={visible} />
        {rows.length ? pager : <Empty filtered onClear={() => setText("")} />}
      </Panel>
    </>
  );
}

export function Queries({ query }: { query: URLSearchParams }) {
  const server = connection === "quack";
  const wanted = query.get("show") ?? "";
  const [show, setShow] = useState(
    wanted === "failed" || (server && wanted === "running") ? wanted : "all",
  );
  const [source, setSource] = useState("dsui");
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
            ...(server
              ? [
                  {
                    value: "running",
                    label: "Running",
                    tone: "running",
                    count: sessions.length,
                  },
                ]
              : []),
            { value: "failed", label: "Failed" },
          ]}
        />
        <span className="ax-grow" />
        {server && show === "all" ? (
          <Segments
            label="Sent from"
            value={source}
            onChange={setSource}
            options={[
              { value: "dsui", label: "From DSUI" },
              { value: "everyone", label: "All clients" },
            ]}
          />
        ) : null}
      </Toolbar>
      {show === "running" ? <Running /> : null}
      {show === "all" && server && source === "everyone" ? <ServerLog /> : null}
      {show === "failed" || (show === "all" && source === "dsui") ? (
        <History failed={show === "failed"} />
      ) : null}
    </>
  );
}

export function RunPage({ item }: { item: Run }) {
  return (
    <>
      <Header
        art="performance"
        title="Query"
        crumbs={[["Queries", "/queries"]]}
        meta={
          <>
            <Pill
              tone={item.error ? "failed" : "success"}
              label={item.error ? item.error.kind : "Succeeded"}
            />
            <span>{stampSeconds(item.at)}</span>
          </>
        }
      />
      {item.error ? (
        <pre className="rx-error" role="alert">
          {item.error.kind}: {item.error.message}
        </pre>
      ) : null}
      <Tiles
        items={[
          { label: "Duration", value: millis(item.ms) },
          ...(item.error
            ? []
            : [{ label: "Rows", value: item.rows.toLocaleString("en") }]),
        ]}
      />
      <CodePanel title="Statement" what="Statement" text={item.sql}>
        <Button
          variant="secondary"
          size="small"
          onClick={() => go(sqlPath(item.sql))}
        >
          Open in SQL
        </Button>
      </CodePanel>
    </>
  );
}
