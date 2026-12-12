import { Button, Menu, Modal, notify, Tooltip } from "@northgraindata/dsui-ui";
import { useEffect, useRef, useState } from "react";
import type {
  SqlWorkbenchProps,
  WorkbenchRelation,
  WorkbenchSchema,
} from "../primitives/sql-workbench";
import { type ComponentProps, componentProps } from "../runtime";
import { DataTable } from "./data-table";
import { saveFile } from "./files";
import { WorkbenchIcon } from "./icons";
import {
  elapsedLabel,
  parseQueryResult,
  type QueryResultView,
  queryCsv,
} from "./query-editor/query-result";
import { SqlEditor, type SqlEditorHandle } from "./query-editor/sql-editor";
import { actionId } from "./row-action";
import { useData } from "./use-data";

type Client = ComponentProps["client"];

/** Schemas of a long catalog start closed, so the first screen stays short. */
const LONG_CATALOG = 40;

function RowButton({
  icon,
  label,
  onClick,
}: {
  icon: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <Tooltip label={label}>
      <button type="button" aria-label={label} onClick={onClick}>
        <WorkbenchIcon name={icon} size={13} />
      </button>
    </Tooltip>
  );
}

function Explorer({
  schema,
  onPreview,
  onInsert,
}: {
  schema: WorkbenchSchema;
  onPreview: (sql: string) => void;
  onInsert: (name: string) => void;
}) {
  const { relations, database } = schema;
  const [open, setOpen] = useState("");
  const [toggled, setToggled] = useState<readonly string[]>([]);
  const [text, setText] = useState("");
  const [definition, setDefinition] = useState<WorkbenchRelation>();
  const wanted = text.trim().toLowerCase();
  const shown = relations.filter((item) =>
    `${item.schema}.${item.name} ${item.columns.map((c) => c.name).join(" ")}`
      .toLowerCase()
      .includes(wanted),
  );
  const schemas = [...new Set(shown.map((item) => item.schema))];
  const first = relations[0]?.schema;
  const isOpen = (name: string) =>
    Boolean(wanted) ||
    (relations.length > LONG_CATALOG ? name === first : true) !==
      toggled.includes(name);
  return (
    <aside className="dsui-wb-schema" aria-label="Schema">
      <label className="dsui-wb-schema-search">
        <WorkbenchIcon name="search" size={13} />
        <input
          value={text}
          placeholder="Tables and columns"
          aria-label="Search tables and columns"
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <div className="dsui-wb-tree" data-dsui-scroll>
        {schemas.map((name) => (
          <section key={name}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen(name)}
                onClick={() =>
                  setToggled(
                    toggled.includes(name)
                      ? toggled.filter((other) => other !== name)
                      : [...toggled, name],
                  )
                }
              >
                <WorkbenchIcon
                  name={isOpen(name) ? "chevron-down" : "chevron-right"}
                  size={11}
                />
                <span>{database ? `${database}.${name}` : name}</span>
              </button>
            </h3>
            <ul>
              {shown
                .filter((item) => item.schema === name && isOpen(name))
                .map((item) => {
                  const key = `${item.schema}.${item.name}`;
                  const expanded = open === key;
                  return (
                    <li key={key}>
                      <div className="dsui-wb-relation" data-open={expanded}>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          title={item.comment}
                          onClick={() => setOpen(expanded ? "" : key)}
                        >
                          <WorkbenchIcon
                            name={expanded ? "chevron-down" : "chevron-right"}
                            size={12}
                          />
                          <WorkbenchIcon
                            name={item.kind === "view" ? "eye" : "table"}
                            size={13}
                          />
                          <span>{item.name}</span>
                        </button>
                        {item.definition ? (
                          <RowButton
                            icon="sql"
                            label={`Definition of ${item.name}`}
                            onClick={() => setDefinition(item)}
                          />
                        ) : null}
                        <RowButton
                          icon="play"
                          label={`Select from ${item.name}`}
                          onClick={() =>
                            onPreview(
                              `SELECT *\nFROM ${item.qualified}\nLIMIT 100;`,
                            )
                          }
                        />
                      </div>
                      {expanded ? (
                        <ul className="dsui-wb-fields">
                          {item.columns.map((column) => (
                            <li key={column.name}>
                              <button
                                type="button"
                                title={[
                                  column.comment,
                                  column.nullable ? "Can be null" : "",
                                  "Click to insert",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                                onClick={() => onInsert(column.name)}
                              >
                                <span>{column.name}</span>
                                <code>{column.type}</code>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
        {shown.length ? null : (
          <p>{relations.length ? "Nothing matches." : "No tables yet."}</p>
        )}
      </div>
      {definition ? (
        <Modal
          open
          onOpenChange={(next) => {
            if (!next) setDefinition(undefined);
          }}
          title={definition.qualified}
          description="View definition"
        >
          <pre className="dsui-wb-definition">{definition.definition}</pre>
        </Modal>
      ) : null}
    </aside>
  );
}

type Outcome = { error: string } | { result: QueryResultView; sql: string };

function Results({
  outcome,
  running,
  download,
  onDownload,
}: {
  outcome?: Outcome;
  running: boolean;
  download?: SqlWorkbenchProps["download"];
  onDownload: (sql: string, format: string) => void;
}) {
  const worked = outcome && "result" in outcome ? outcome : undefined;
  const error = outcome && "error" in outcome ? outcome.error : "";
  const rows = worked?.result.rows.length ?? 0;
  return (
    <section className="dsui-wb-output" aria-label="Result" aria-busy={running}>
      <header>
        <h2>{error ? "Error" : "Result"}</h2>
        <span className="dsui-wb-count" role="status">
          {running
            ? "Running…"
            : worked
              ? [
                  `${rows.toLocaleString("en-US")} ${rows === 1 ? "row" : "rows"}`,
                  worked.result.elapsedMs === undefined
                    ? ""
                    : elapsedLabel(worked.result.elapsedMs),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : ""}
        </span>
        {worked && download ? (
          <Menu
            align="end"
            trigger={
              <Button variant="ghost" size="small">
                <WorkbenchIcon name="download" size={13} />
                Download
              </Button>
            }
            items={download.formats.map((format) => ({
              label: format.toUpperCase(),
              onSelect: () => onDownload(worked.sql, format),
            }))}
          />
        ) : null}
      </header>
      {worked ? (
        <DataTable
          className="dsui-wb-grid"
          columns={worked.result.columns}
          rows={worked.result.rows}
          rowNumbers
        />
      ) : error ? (
        <pre className="dsui-wb-error" role="alert">
          {error}
        </pre>
      ) : (
        <p className="dsui-wb-idle">
          <WorkbenchIcon name="table" size={26} />
          <span>
            Press <kbd>⌘</kbd>
            <kbd>↵</kbd> to run the statement
          </span>
        </p>
      )}
    </section>
  );
}

const message = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Query failed";

/** What the tool says about the statement, once the typing pauses. */
function Estimate({
  client,
  action,
  sql,
}: {
  client: Client;
  action: string;
  sql: string;
}) {
  const [said, setSaid] = useState<{ text: string; ok: boolean }>();
  useEffect(() => {
    setSaid(undefined);
    if (!sql.trim()) return;
    let current = true;
    const timer = setTimeout(async () => {
      const response = await client.executeAction({
        actionId: action,
        input: { sql },
      });
      if (!current) return;
      setSaid(
        response.status === "success"
          ? (response.data as { text: string; ok: boolean })
          : { text: response.message ?? "Could not check", ok: false },
      );
    }, 600);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [client, action, sql]);
  return said ? (
    <span className="dsui-wb-estimate" data-ok={said.ok} role="status">
      {said.text}
    </span>
  ) : null;
}

/** The statement a reader left, kept for their return to the page. */
function useStatement(key: string, start: string, preferStart: boolean) {
  const read = () => {
    try {
      return window.sessionStorage.getItem(key) ?? undefined;
    } catch {
      return undefined;
    }
  };
  const [sql, setSql] = useState(() =>
    preferStart ? start : (read() ?? start),
  );
  return [
    sql,
    (next: string) => {
      setSql(next);
      try {
        window.sessionStorage.setItem(key, next);
      } catch {
        // Storage may be refused; the statement then lasts for this view.
      }
    },
  ] as const;
}

function Workbench({
  client,
  props,
}: {
  client: Client;
  props: SqlWorkbenchProps;
}) {
  const schema = useData<WorkbenchSchema>(client, props.schema);
  const analyzeAvailable = useData<{ available: boolean }>(
    client,
    props.analyze?.available,
  );
  const runId = actionId(props.run);
  const [sql, setSql] = useStatement(
    `dsui:sql:${runId}`,
    props.initialSql ?? "",
    props.preferInitialSql ?? false,
  );
  const [outcome, setOutcome] = useState<Outcome>();
  const [running, setRunning] = useState(false);
  const inFlight = useRef(false);
  const editor = useRef<SqlEditorHandle>(null);
  const run = async (statement = sql) => {
    if (!statement.trim() || inFlight.current) return;
    inFlight.current = true;
    setRunning(true);
    setOutcome(undefined);
    const started = performance.now();
    try {
      const response = await client.executeAction({
        actionId: runId,
        input: { sql: statement },
      });
      if (response.status !== "success")
        throw new Error(response.message ?? "Query failed");
      const result = parseQueryResult(response.data);
      setOutcome({
        sql: statement,
        result: {
          ...result,
          elapsedMs: result.elapsedMs ?? performance.now() - started,
        },
      });
    } catch (cause) {
      setOutcome({ error: message(cause) });
    } finally {
      inFlight.current = false;
      setRunning(false);
    }
  };
  const download = async (statement: string, format: string) => {
    if (!props.download) return;
    try {
      if (!props.download.action) {
        if (!outcome || !("result" in outcome)) return;
        const content =
          format.toUpperCase() === "CSV"
            ? queryCsv(outcome.result)
            : JSON.stringify(outcome.result.rows, null, 2);
        const url = URL.createObjectURL(
          new Blob([content], {
            type:
              format.toUpperCase() === "CSV"
                ? "text/csv;charset=utf-8"
                : "application/json",
          }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = `query.${format.toLowerCase()}`;
        link.click();
        URL.revokeObjectURL(url);
        return;
      }
      const response = await client.executeAction({
        actionId: actionId(props.download.action),
        input: { sql: statement, format },
      });
      if (response.status !== "success")
        throw new Error(response.message ?? "Download failed");
      saveFile(response.data);
    } catch (cause) {
      notify.error("Download failed", { description: message(cause) });
    }
  };
  const worked = Boolean(outcome && "result" in outcome);
  return (
    <div className="dsui-wb">
      {schema.data ? (
        <Explorer
          schema={schema.data}
          onInsert={(name) => editor.current?.insertText(name)}
          onPreview={(next) => {
            setSql(next);
            void run(next);
          }}
        />
      ) : (
        <aside className="dsui-wb-schema" aria-label="Schema">
          <p
            className="dsui-wb-schema-state"
            role={schema.error ? "alert" : undefined}
          >
            {schema.error ?? "Loading schema…"}
          </p>
        </aside>
      )}
      <div className="dsui-wb-main">
        <div className="dsui-wb-runbar">
          <Button
            size="small"
            disabled={running || !sql.trim()}
            onClick={() => void run()}
          >
            <WorkbenchIcon name="play" size={12} />
            Run
            <kbd>⌘↵</kbd>
          </Button>
          {props.estimate ? (
            <Estimate
              client={client}
              action={actionId(props.estimate)}
              sql={sql}
            />
          ) : null}
          {props.explain ? (
            <Button
              variant="ghost"
              size="small"
              disabled={running || !sql.trim()}
              onClick={async () => {
                setRunning(true);
                setOutcome(undefined);
                try {
                  const response = await client.executeAction({
                    actionId: actionId(props.explain),
                    input: { sql },
                  });
                  if (response.status !== "success")
                    throw new Error(response.message ?? "Explain failed");
                  setOutcome({ sql, result: parseQueryResult(response.data) });
                } catch (cause) {
                  setOutcome({ error: message(cause) });
                } finally {
                  setRunning(false);
                }
              }}
            >
              <WorkbenchIcon name="bolt" size={13} />
              Explain
            </Button>
          ) : null}
          {props.analyze &&
          (!props.analyze.available || analyzeAvailable.data?.available) ? (
            <Button
              variant="ghost"
              size="small"
              disabled={
                running ||
                !/^\s*(select|with|from)\b/i.test(sql) ||
                /\b(insert|update|delete|create|drop|alter|copy|attach|detach)\b/i.test(
                  sql,
                )
              }
              title="Runs the statement on the server and measures it"
              onClick={async () => {
                if (!props.analyze) return;
                setRunning(true);
                setOutcome(undefined);
                try {
                  const response = await client.executeAction({
                    actionId: actionId(props.analyze.action),
                    input: { sql },
                  });
                  if (response.status !== "success")
                    throw new Error(
                      response.message ?? "Explain analyze failed",
                    );
                  setOutcome({ sql, result: parseQueryResult(response.data) });
                } catch (cause) {
                  setOutcome({ error: message(cause) });
                } finally {
                  setRunning(false);
                }
              }}
            >
              <WorkbenchIcon name="clock" size={13} />
              Explain analyze
            </Button>
          ) : null}
          <span className="dsui-toolbar-grow" />
          {props.handOver ? (
            <Button
              variant="ghost"
              size="small"
              disabled={!worked}
              onClick={() => {
                if (outcome && "sql" in outcome)
                  client.navigate(
                    `${props.handOver?.path}?sql=${encodeURIComponent(outcome.sql)}`,
                  );
              }}
            >
              <WorkbenchIcon name="plus" size={13} />
              {props.handOver.label}
            </Button>
          ) : null}
        </div>
        <div className="dsui-wb-editor">
          <SqlEditor
            ref={editor}
            label="SQL statement"
            value={sql}
            onChange={setSql}
            onRun={() => void run()}
          />
        </div>
        <Results
          outcome={outcome}
          running={running}
          download={props.download}
          onDownload={download}
        />
      </div>
    </div>
  );
}

export default function SqlWorkbenchView({ client, node }: ComponentProps) {
  const props = componentProps<SqlWorkbenchProps>(node);
  return props ? <Workbench client={client} props={props} /> : null;
}
