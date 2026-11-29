/*
 * One dashboard: what the data says, and editing its SQL beside a live preview.
 * The preview is a temporary dashboard on Shaper, so nothing is saved by it.
 */
import { Button, ConfirmDialog, Menu, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Editor } from "../shared/editor";
import { Glyph } from "../shared/glyphs";
import { stamp } from "../shared/time";
import { go, IconButton, Panel } from "../shared/ui";
import { Board, boardSql } from "./board";
import type { Dashboard } from "./data";
import { copy, Field, FormDialog, folderPath, Header, Shared } from "./parts";

const labelsIn = (sql: string) =>
  new Set(
    [...sql.matchAll(/'([^'\n]*)'::(?:LABEL|DOWNLOAD_CSV)/g)].map((m) => m[1]),
  );

const errorIn = (sql: string) => {
  const missing = /\bmissing_\w+/.exec(sql)?.[0];
  if (missing)
    return `Catalog Error: Table with name ${missing} does not exist!`;
  return sql.trim() ? undefined : "The dashboard has no SQL.";
};

function EditView({
  sql,
  saved,
  onChange,
  onSave,
}: {
  sql: string;
  saved: string;
  onChange: (sql: string) => void;
  onSave: () => void;
}) {
  const [shown, setShown] = useState(sql);
  const [error, setError] = useState(() => errorIn(sql));
  const preview = () => {
    const found = errorIn(sql);
    setError(found);
    // A broken query keeps the last good preview on screen.
    if (!found) setShown(sql);
  };
  const labels = labelsIn(shown);
  return (
    <div className="sx-edit">
      <Panel
        title="SQL"
        aside={
          <span className="sx-actions">
            <Button variant="secondary" size="small" onClick={preview}>
              <Glyph name="play" size={13} />
              Preview
              <kbd>⌘↵</kbd>
            </Button>
            <Button
              size="small"
              disabled={sql === saved || Boolean(errorIn(sql))}
              onClick={onSave}
            >
              Save
            </Button>
          </span>
        }
        flush
      >
        {error ? (
          <pre className="sx-error" role="alert">
            {error}
          </pre>
        ) : null}
        <Editor
          label="Dashboard SQL"
          value={sql}
          onChange={onChange}
          onRun={preview}
        />
      </Panel>
      <div className="sx-preview">
        <p>
          Preview
          {shown === sql ? null : <b>The SQL has changed since this preview</b>}
        </p>
        <Board shows={(label) => labels.has(label)} />
      </div>
    </div>
  );
}

export function DashboardPage({
  item,
  query,
}: {
  item: Dashboard;
  query: URLSearchParams;
}) {
  const [editing, setEditing] = useState(query.get("mode") === "edit");
  const [saved, setSaved] = useState(boardSql);
  const [sql, setSql] = useState(boardSql);
  const { visibility } = item;
  const [renaming, setRenaming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [reloaded, setReloaded] = useState(false);
  const trail = item.path.split("/").filter(Boolean);
  return (
    <>
      <Header
        art="dashboards"
        title={item.name}
        crumbs={[
          ["Dashboards", "/dashboards"],
          ...trail.map((name, index): [string, string] => [
            name,
            folderPath(`/${trail.slice(0, index + 1).join("/")}/`),
          ]),
        ]}
        meta={
          <>
            <Shared visibility={visibility} />
            <span>
              Changed {stamp(item.updated)} by {item.updatedBy}
            </span>
            <span>
              {reloaded ? "Data from just now" : "Data from Today 13:58"}
            </span>
          </>
        }
        actions={
          editing ? (
            <Button
              variant="secondary"
              onClick={() => {
                setSql(saved);
                setEditing(false);
              }}
            >
              {sql === saved ? "Done" : "Discard changes"}
            </Button>
          ) : (
            <>
              <IconButton
                icon="retry"
                label="Reload data"
                onClick={() => setReloaded(true)}
              />
              <Menu
                align="end"
                trigger={
                  <Button variant="secondary">
                    <Glyph name="download" />
                    Export
                  </Button>
                }
                items={["PDF", "PNG", "CSV", "XLSX"].map((kind) => ({
                  label: kind,
                  onSelect: () =>
                    notify.success(
                      `${item.name}.${kind.toLowerCase()}: download started (prototype)`,
                    ),
                }))}
              />
              {visibility === "private" ? null : (
                <Button
                  variant="secondary"
                  onClick={() =>
                    copy(`https://shaper.example/view/${item.id}`, "Link")
                  }
                >
                  <Glyph name="link" />
                  Copy link
                </Button>
              )}
              <Button onClick={() => setEditing(true)}>
                <Glyph name="edit" />
                Edit
              </Button>
              <Menu
                align="end"
                trigger={
                  <Button variant="ghost" size="icon" aria-label="More actions">
                    <Glyph name="more" />
                  </Button>
                }
                items={[
                  {
                    label: "Rename",
                    icon: <Glyph name="edit" size={14} />,
                    onSelect: () => setRenaming(true),
                  },
                  {
                    label: "Share in Shaper",
                    icon: <Glyph name="link" size={14} />,
                    onSelect: () =>
                      notify.success(
                        "Opens the dashboard in Shaper (prototype)",
                      ),
                  },
                  {
                    label: "Delete",
                    icon: <Glyph name="trash" size={14} />,
                    tone: "danger",
                    onSelect: () => setRemoving(true),
                  },
                ]}
              />
            </>
          )
        }
      />
      {editing ? (
        <EditView
          sql={sql}
          saved={saved}
          onChange={setSql}
          onSave={() => {
            setSaved(sql);
            notify.success("Dashboard saved (prototype)");
          }}
        />
      ) : (
        <Board shows={(label) => labelsIn(saved).has(label)} />
      )}
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={`Delete ${item.name}?`}
        description={
          visibility === "private"
            ? "The dashboard is removed from Shaper. This cannot be undone."
            : "The dashboard is removed from Shaper and its shared link stops working. This cannot be undone."
        }
        confirmLabel="Delete dashboard"
        tone="danger"
        onConfirm={() => {
          notify.success("Delete dashboard: done (prototype)");
        }}
      />
      {renaming ? (
        <FormDialog
          title="Rename dashboard"
          confirm="Rename"
          done="Dashboard renamed"
          onClose={() => setRenaming(false)}
        >
          <Field label="Name" initial={item.name} />
        </FormDialog>
      ) : null}
    </>
  );
}

export function NewDashboard({ query }: { query: URLSearchParams }) {
  const from = query.get("sql");
  const [sql, setSql] = useState(
    from
      ? `SELECT 'Total'::LABEL;\n${from.trim().replace(/;$/, "")};\n`
      : boardSql,
  );
  const [naming, setNaming] = useState(false);
  return (
    <>
      <Header
        art="dashboards"
        title="New dashboard"
        crumbs={[["Dashboards", "/dashboards"]]}
        actions={
          <Button variant="secondary" onClick={() => go("/dashboards")}>
            Cancel
          </Button>
        }
      />
      <EditView
        sql={sql}
        saved=""
        onChange={setSql}
        onSave={() => setNaming(true)}
      />
      {naming ? (
        <FormDialog
          title="Save dashboard"
          confirm="Create"
          done="Dashboard created"
          onClose={() => setNaming(false)}
        >
          <Field label="Name" />
          <Field label="Folder" initial="/" />
        </FormDialog>
      ) : null}
    </>
  );
}
