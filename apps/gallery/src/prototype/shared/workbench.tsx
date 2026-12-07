/*
 * One statement beside what there is to query: schema, editor and result in
 * one frame that fills the window.
 */
import { Button, Menu, Modal, notify } from "@northgraindata/dsui-ui";
import {
  type ReactNode,
  type Ref,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { DataTable } from "../../../../../packages/adapter-sdk/src/components/ui/data-table";
import { Editor, type SqlEditorHandle } from "./editor";
import { Glyph } from "./glyphs";
import { Segments, useRemembered } from "./list";
import { Source } from "./source";
import { IconButton } from "./ui";
import "./workbench.css";

export interface Relation {
  name: string;
  kind: "table" | "view";
  schema: string;
  comment?: string;
  columns: {
    name: string;
    type: string;
    nullable?: boolean;
    comment?: string;
  }[];
  definition?: string;
}

export type Rows = {
  columns: string[];
  /** The server's type of each column, where it says. */
  types?: string[];
  rows: string[][];
  total: number;
  /** What the server reports about the run, such as rows read. */
  stats?: string;
  /** How the server carried the statement out. */
  profile?: ReactNode;
};
export type Result =
  | { error: string }
  /** Shown instead of rows: a plan, or a measurement under its own name. */
  | { plan: ReactNode; title?: string }
  | Rows;

export interface WorkbenchHandle {
  show: (result: Result | undefined) => void;
}

export interface WorkbenchProps {
  /** Keeps this editor's statement and open tables apart from another's. */
  id: string;
  relations: readonly Relation[];
  /** Named before each schema, where the tool has one database. */
  database?: string;
  /** How a statement names a relation. */
  qualified: (relation: Relation) => string;
  firstOpen: string;
  firstSql: string;
  /** A statement handed over from another page. */
  sql?: string;
  execute: (sql: string) => Result;
  downloads: readonly string[];
  /** Beside Run, with the statement and whether it last returned rows. */
  tools?: (sql: string, show: (result: Result) => void) => ReactNode;
  actions?: (sql: string, worked: boolean) => ReactNode;
  ref?: Ref<WorkbenchHandle>;
}

function Explorer({
  id,
  relations,
  database,
  qualified,
  firstOpen,
  onPreview,
  onInsert,
}: Pick<
  WorkbenchProps,
  "id" | "relations" | "database" | "qualified" | "firstOpen"
> & {
  onPreview: (sql: string) => void;
  onInsert: (name: string) => void;
}) {
  const [open, setOpen] = useRemembered(`${id}:open`, firstOpen);
  const [closed, setClosed] = useRemembered<readonly string[]>(
    `${id}:closed`,
    // A long catalog starts with only the first open record's schema.
    relations.length > 40
      ? [...new Set(relations.map((item) => item.schema))].filter(
          (schema) => !firstOpen.startsWith(`${schema}.`),
        )
      : [],
  );
  const [text, setText] = useState("");
  const [definition, setDefinition] = useState<Relation>();
  const wanted = text.trim().toLowerCase();
  const shown = relations.filter((item) =>
    `${item.schema}.${item.name} ${item.columns.map((c) => c.name).join(" ")}`
      .toLowerCase()
      .includes(wanted),
  );
  return (
    <aside className="wb-schema" aria-label="Schema">
      <label className="wb-schema-search">
        <Glyph name="search" size={13} />
        <input
          value={text}
          placeholder="Tables and columns"
          aria-label="Search tables and columns"
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <div className="wb-tree" data-dsui-scroll>
        {[...new Set(shown.map((item) => item.schema))].map((schema) => (
          <section key={schema}>
            <h3>
              <button
                type="button"
                aria-expanded={Boolean(wanted) || !closed.includes(schema)}
                onClick={() =>
                  setClosed(
                    closed.includes(schema)
                      ? closed.filter((name) => name !== schema)
                      : [...closed, schema],
                  )
                }
              >
                <Glyph
                  name={wanted || !closed.includes(schema) ? "down" : "right"}
                  size={11}
                />
                <span>{database ? `${database}.${schema}` : schema}</span>
              </button>
            </h3>
            <ul>
              {shown
                .filter(
                  (item) =>
                    item.schema === schema &&
                    (wanted || !closed.includes(schema)),
                )
                .map((item) => {
                  const key = `${item.schema}.${item.name}`;
                  const expanded = open === key;
                  return (
                    <li key={key}>
                      <div className="wb-relation" data-open={expanded}>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          title={item.comment}
                          onClick={() => setOpen(expanded ? "" : key)}
                        >
                          <Glyph name={expanded ? "down" : "right"} size={12} />
                          <Glyph name={item.kind} size={13} />
                          <span>{item.name}</span>
                        </button>
                        {item.definition ? (
                          <IconButton
                            icon="sql"
                            label={`Definition of ${item.name}`}
                            onClick={() => setDefinition(item)}
                          />
                        ) : null}
                        <IconButton
                          icon="play"
                          label={`Select from ${item.name}`}
                          onClick={() =>
                            onPreview(
                              `SELECT *\nFROM ${qualified(item)}\nLIMIT 100;`,
                            )
                          }
                        />
                      </div>
                      {expanded ? (
                        <ul className="wb-fields">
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
        {shown.length ? null : <p>Nothing matches.</p>}
      </div>
      {definition ? (
        <Modal
          open
          onOpenChange={(next) => {
            if (!next) setDefinition(undefined);
          }}
          title={qualified(definition)}
          description="View definition"
        >
          <div className="ax-app ax-modal sx-modal sx-run">
            <Source name="view.sql" text={definition.definition ?? ""} />
          </div>
        </Modal>
      ) : null}
    </aside>
  );
}

/** Result rows, drawn by the table real adapters use. */
export function ResultGrid({
  columns,
  types,
  rows,
}: Pick<Rows, "columns" | "types" | "rows">) {
  // The table forgets its sort order when it is handed new arrays.
  const fields = useMemo(
    () => columns.map((name, at) => ({ name, type: types?.[at] })),
    [columns, types],
  );
  const records = useMemo(
    () =>
      rows.map((row) =>
        Object.fromEntries(columns.map((name, at) => [name, row[at]])),
      ),
    [columns, rows],
  );
  return (
    <DataTable className="wb-grid" columns={fields} rows={records} rowNumbers />
  );
}

function Results({
  result,
  downloads,
}: {
  result?: Result;
  downloads: readonly string[];
}) {
  const rows = result && "rows" in result ? result : undefined;
  const plan = result && "plan" in result ? result.plan : undefined;
  const [view, setView] = useState("rows");
  const profile = rows?.profile && view === "profile" ? rows.profile : plan;
  return (
    <section
      className="wb-output"
      aria-label="Result"
      data-view={profile ? "profile" : "rows"}
    >
      <header>
        {rows?.profile ? (
          <Segments
            label="Result view"
            value={view}
            onChange={setView}
            options={[
              { value: "rows", label: "Result" },
              { value: "profile", label: "Profile" },
            ]}
          />
        ) : (
          <h2>
            {result && "error" in result
              ? "Error"
              : result && "plan" in result
                ? (result.title ?? "Plan")
                : "Result"}
          </h2>
        )}
        {rows ? (
          <span className="wb-count">
            {rows.total > rows.rows.length
              ? `First ${rows.rows.length} of ${rows.total.toLocaleString("en")} rows`
              : `${rows.total} ${rows.total === 1 ? "row" : "rows"}`}
          </span>
        ) : null}
        {rows?.stats ? <span className="wb-count">{rows.stats}</span> : null}
        {rows ? (
          <Menu
            align="end"
            trigger={
              <Button variant="ghost" size="small">
                <Glyph name="download" size={13} />
                Download
              </Button>
            }
            items={downloads.map((kind) => ({
              label: kind,
              onSelect: () =>
                notify.success(
                  `result.${kind.toLowerCase()}: download started (prototype)`,
                ),
            }))}
          />
        ) : null}
      </header>
      {profile ? (
        <div className="wb-plan" data-dsui-scroll>
          {profile}
        </div>
      ) : rows ? (
        <ResultGrid {...rows} />
      ) : result && "error" in result ? (
        <pre className="wb-error" role="alert">
          {result.error}
        </pre>
      ) : (
        <p className="wb-idle">
          <Glyph name="table" size={26} />
          <span>
            Press <kbd>⌘</kbd>
            <kbd>↵</kbd> to run the statement
          </span>
        </p>
      )}
    </section>
  );
}

export function Workbench(props: WorkbenchProps) {
  const { id, execute, downloads, tools, actions, firstSql } = props;
  const [remembered, setSql] = useRemembered(`${id}:sql`, firstSql);
  const [handed, setHanded] = useState(props.sql);
  const sql = handed ?? remembered;
  const change = (next: string) => {
    setHanded(undefined);
    setSql(next);
  };
  const [result, setResult] = useState<Result>();
  const editor = useRef<SqlEditorHandle>(null);
  useImperativeHandle(props.ref, () => ({ show: setResult }), []);
  const run = () => setResult(execute(sql));
  const worked = Boolean(result && "rows" in result);
  return (
    <div className="wb">
      <Explorer
        {...props}
        onInsert={(name) => editor.current?.insertText(name)}
        onPreview={(next) => {
          change(next);
          setResult(execute(next));
        }}
      />
      <div className="wb-workbench">
        <div className="wb-runbar">
          <Button size="small" disabled={!sql.trim()} onClick={run}>
            <Glyph name="play" size={12} />
            Run
            <kbd>⌘↵</kbd>
          </Button>
          {tools?.(sql, setResult)}
          <span className="wb-spacer" />
          {actions?.(sql, worked)}
        </div>
        <Editor
          ref={editor}
          label="SQL statement"
          value={sql}
          onChange={change}
          onRun={run}
          fill
        />
        <Results result={result} downloads={downloads} />
      </div>
    </div>
  );
}
