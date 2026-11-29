/*
 * A dashboard's SQL beside what it draws. The preview is a temporary
 * dashboard on Shaper, so nothing is saved by it.
 */
import { SqlEditor } from "@northgraindata/dsui-adapter-sdk/components/ui/query-editor/sql-editor";
import { Button, notify } from "@northgraindata/dsui-ui";
import { useEffect, useRef, useState } from "react";
import { art } from "../art.js";
import { EmbedFrame } from "./embed-frame.js";
import {
  FormDialog,
  Header,
  Icon,
  type LoadedApp,
  Panel,
  pageProps,
  useApp,
  useFolders,
  type ViewProps,
} from "./parts.js";
import { messageOf, perform } from "./perform.js";
import { Styles } from "./styles.js";

const STARTER =
  "SELECT 'My dashboard'::SECTION;\nSELECT 'Orders'::LABEL;\nSELECT 42 AS orders;\n";

/** A statement handed over from the SQL page, as a dashboard of one table. */
export const fromStatement = (sql: string) =>
  `SELECT 'Result'::LABEL;\n${sql.trim().replace(/;$/, "")};\n`;

function Editor({
  client,
  app,
  start,
  onSaved,
  onChanged,
}: {
  client: ViewProps["client"];
  /** Absent for a new dashboard. */
  app?: LoadedApp;
  start: string;
  onSaved: () => void;
  /** Told whether the editor holds SQL that is not saved. */
  onChanged?: (changed: boolean) => void;
}) {
  const [saved, setSaved] = useState(app?.content ?? "");
  const [sql, setSql] = useState(start);
  const [preview, setPreview] = useState<{ id: string; sql: string }>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<"preview" | "save">();
  const [naming, setNaming] = useState(false);
  const folders = useFolders(client, naming);
  const asked = useRef(0);

  const show = async (statement: string) => {
    if (!statement.trim()) return;
    const mine = ++asked.current;
    setBusy("preview");
    try {
      const { id } = await perform<{ id: string }>(
        client,
        "preview-dashboard",
        { sql: statement },
      );
      if (mine !== asked.current) return;
      setError(undefined);
      setPreview({ id, sql: statement });
    } catch (cause) {
      // A broken query keeps the last good preview on screen.
      if (mine === asked.current) setError(messageOf(cause));
    } finally {
      if (mine === asked.current) setBusy(undefined);
    }
  };
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void show(start);
  });

  const save = async () => {
    if (!app) return setNaming(true);
    setBusy("save");
    try {
      await perform(client, "update-app", {
        id: app.id,
        type: "dashboard",
        content: sql,
      });
      setSaved(sql);
      notify.success("Dashboard saved");
      onSaved();
    } catch (cause) {
      notify.error("Save failed", { description: messageOf(cause) });
    } finally {
      setBusy(undefined);
    }
  };
  const changed = sql !== saved;
  useEffect(() => onChanged?.(changed), [changed, onChanged]);
  return (
    <div className="shx-edit">
      <Panel
        title="SQL"
        aside={
          <span className="shx-actions">
            <Button
              variant="secondary"
              size="small"
              disabled={!sql.trim() || busy !== undefined}
              onClick={() => void show(sql)}
            >
              <Icon name="play" size={13} />
              Preview
              <kbd>⌘↵</kbd>
            </Button>
            <Button
              size="small"
              disabled={!changed || !sql.trim() || busy === "save"}
              onClick={() => void save()}
            >
              Save
            </Button>
          </span>
        }
      >
        {error ? (
          <pre className="shx-error" role="alert">
            {error}
          </pre>
        ) : null}
        <div className="shx-code">
          <SqlEditor
            label="Dashboard SQL"
            value={sql}
            onChange={setSql}
            onRun={() => void show(sql)}
          />
        </div>
      </Panel>
      <div className="shx-preview">
        <p className="shx-label">
          Preview
          {preview && preview.sql !== sql ? (
            <b>The SQL has changed since this preview</b>
          ) : null}
        </p>
        {preview ? (
          <EmbedFrame
            key={preview.id}
            client={client}
            dashboardId={preview.id}
            label="Dashboard preview"
          />
        ) : (
          <p className="shx-idle">
            {busy === "preview"
              ? "Preparing the preview…"
              : "Nothing to preview yet."}
          </p>
        )}
      </div>
      {naming ? (
        <FormDialog
          title="Save dashboard"
          confirm="Create"
          fields={[
            { name: "name", label: "Name" },
            {
              name: "path",
              label: "Folder",
              initial: "/",
              suggestions: folders,
            },
          ]}
          onSubmit={async ({ name = "", path = "/" }) => {
            const created = await perform<{ id: string }>(
              client,
              "create-app",
              { type: "dashboard", name, path, content: sql },
            );
            notify.success("Dashboard created");
            client.navigate(`/dashboards/${encodeURIComponent(created.id)}`);
          }}
          onClose={() => setNaming(false)}
        />
      ) : null}
    </div>
  );
}

function Existing({ client, id }: { client: ViewProps["client"]; id: string }) {
  const { app, error, reload } = useApp(client, id);
  const view = `/dashboards/${encodeURIComponent(id)}`;
  const [changed, setChanged] = useState(false);
  return (
    <>
      <Header
        client={client}
        art={art.dashboards}
        title={app?.name ?? "Dashboard"}
        crumbs={[{ label: "Dashboards", link: "/dashboards" }]}
        actions={
          <Button variant="secondary" onClick={() => client.navigate(view)}>
            {changed ? "Discard changes" : "Done"}
          </Button>
        }
      />
      {error ? <p role="alert">{error}</p> : null}
      {app ? (
        <Editor
          key={app.id}
          client={client}
          app={app}
          start={app.content}
          onSaved={() => void reload()}
          onChanged={setChanged}
        />
      ) : error ? null : (
        <p aria-busy="true">Loading…</p>
      )}
    </>
  );
}

export default function DashboardEditor({ client, node }: ViewProps) {
  const { id, statement } = pageProps<{ id: string; statement: string }>(node);
  return (
    <div className="shx">
      <Styles />
      {id ? (
        <Existing client={client} id={id} />
      ) : (
        <>
          <Header
            client={client}
            art={art.dashboards}
            title="New dashboard"
            crumbs={[{ label: "Dashboards", link: "/dashboards" }]}
            actions={
              <Button
                variant="secondary"
                onClick={() => client.navigate("/dashboards")}
              >
                Cancel
              </Button>
            }
          />
          <Editor
            client={client}
            start={statement ? fromStatement(statement) : STARTER}
            onSaved={() => undefined}
          />
        </>
      )}
    </div>
  );
}
