/*
 * One task: its schedule, its latest run and its SQL. Shaper runs a task on
 * demand only for a signed-in user, so that stays in Shaper.
 */

import { useDisplayPreferences } from "@northgraindata/dsui-adapter-sdk/components/ui/preferences";
import { SqlEditor } from "@northgraindata/dsui-adapter-sdk/components/ui/query-editor/sql-editor";
import {
  clockDuration,
  shortStamp,
} from "@northgraindata/dsui-adapter-sdk/components/ui/record-format";
import {
  Button,
  ConfirmDialog,
  notify,
  Tooltip,
} from "@northgraindata/dsui-ui";
import { useState } from "react";
import { art } from "../art.js";
import {
  codeHeight,
  FormDialog,
  Header,
  Icon,
  type LoadedApp,
  Panel,
  pageProps,
  remove,
  rename,
  useApp,
  useFolders,
  type ViewProps,
} from "./parts.js";
import { messageOf, perform } from "./perform.js";
import { scheduleOf } from "./schedule.js";
import { Styles } from "./styles.js";

const STARTER =
  "SELECT date_trunc('hour', now() + INTERVAL '1 hour')::TIMESTAMP::SCHEDULE;\n\nSELECT 1;\n";

const CRUMBS = [{ label: "Tasks", link: "/tasks" }];

function Facts({ app }: { app: LoadedApp }) {
  const settings = useDisplayPreferences();
  const { task } = app;
  const schedule = scheduleOf(app.content);
  const took =
    task.lastRunDurationMs === null
      ? ""
      : ` after ${clockDuration(task.lastRunDurationMs)}`;
  return (
    <div className="shx-facts">
      <div data-failed={task.state === "failed"}>
        <span className="shx-label">Last run</span>
        <strong>
          {task.lastRunAt ? shortStamp(task.lastRunAt, settings) : "Never"}
        </strong>
        <small>
          {task.lastRunAt ? `${task.label}${took}` : "No scheduled run yet"}
        </small>
      </div>
      <div>
        <span className="shx-label">Next run</span>
        <strong>
          {task.nextRunAt
            ? shortStamp(task.nextRunAt, settings)
            : "Not scheduled"}
        </strong>
        <small>
          {schedule
            ? "From the ::SCHEDULE statement"
            : "Add a ::SCHEDULE statement to run it again"}
        </small>
      </div>
      <div>
        <span className="shx-label">Schedule</span>
        <code title={schedule}>{schedule ?? "none"}</code>
      </div>
    </div>
  );
}

function Source({
  client,
  renderNode,
  app,
  onSaved,
}: {
  client: ViewProps["client"];
  renderNode: ViewProps["renderNode"];
  app: LoadedApp;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (draft === undefined || !draft.trim()) return;
    setSaving(true);
    try {
      await perform(client, "update-app", {
        id: app.id,
        type: "task",
        content: draft,
      });
      await onSaved();
      setDraft(undefined);
      notify.success("Task saved");
    } catch (cause) {
      notify.error("Save failed", { description: messageOf(cause) });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Panel
      title="SQL"
      aside={
        draft === undefined ? (
          <Button
            variant="secondary"
            size="small"
            onClick={() => setDraft(app.content)}
          >
            Edit
          </Button>
        ) : (
          <span className="shx-actions">
            <Button
              variant="ghost"
              size="small"
              onClick={() => setDraft(undefined)}
            >
              Discard
            </Button>
            <Button
              size="small"
              disabled={saving || draft === app.content || !draft.trim()}
              onClick={() => void save()}
            >
              Save
            </Button>
          </span>
        )
      }
    >
      {draft === undefined ? (
        <div className="shx-source">
          {renderNode(client, {
            kind: "custom",
            props: {
              component: "code-block",
              props: { label: "task.sql", value: app.content, language: "sql" },
            },
          })}
        </div>
      ) : (
        <div className="shx-code" style={codeHeight(draft, 10)}>
          <SqlEditor
            label="Task SQL"
            value={draft}
            onChange={setDraft}
            onRun={() => void save()}
          />
        </div>
      )}
    </Panel>
  );
}

function Task({
  client,
  renderNode,
  id,
}: {
  client: ViewProps["client"];
  renderNode: ViewProps["renderNode"];
  id: string;
}) {
  const { app, error, reload } = useApp(client, id);
  const [dialog, setDialog] = useState<"rename" | "delete">();
  const inShaper = () =>
    window.open(app?.shaperUrl, "_blank", "noopener,noreferrer");
  return (
    <>
      <Header
        client={client}
        art={art.jobs}
        title={app?.name ?? "Task"}
        crumbs={CRUMBS}
        facts={
          app
            ? [
                { kind: "state", label: app.task.label, tone: app.task.tone },
                { kind: "text", label: app.path },
                {
                  kind: "text",
                  label: app.updatedBy
                    ? `Changed by ${app.updatedBy}`
                    : "Changed",
                  at: app.updatedAt,
                },
              ]
            : undefined
        }
        actions={
          app ? (
            <>
              <Button variant="secondary" onClick={inShaper}>
                <Icon name="expand" />
                Open in Shaper
              </Button>
              <Tooltip label="Rename task">
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Rename task"
                  onClick={() => setDialog("rename")}
                >
                  <Icon name="edit" />
                </Button>
              </Tooltip>
              <Tooltip label="Delete task">
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Delete task"
                  onClick={() => setDialog("delete")}
                >
                  <Icon name="trash" />
                </Button>
              </Tooltip>
            </>
          ) : null
        }
      />
      {error ? <p role="alert">{error}</p> : null}
      {app ? (
        <>
          <Facts app={app} />
          {app.task.state === "failed" ? (
            <div className="shx-notice" role="note">
              <span>
                <strong>
                  Shaper does not keep the error of a scheduled run.
                </strong>{" "}
                Run the task in Shaper to see which statement fails and why.
              </span>
              <Button variant="secondary" size="small" onClick={inShaper}>
                Open in Shaper
              </Button>
            </div>
          ) : null}
          <Source
            client={client}
            renderNode={renderNode}
            app={app}
            onSaved={reload}
          />
          {dialog === "rename" ? (
            <FormDialog
              title="Rename task"
              confirm="Rename"
              fields={[{ name: "name", label: "Name", initial: app.name }]}
              onSubmit={async ({ name = "" }) => {
                await rename(client, app, name);
                await reload();
              }}
              onClose={() => setDialog(undefined)}
            />
          ) : null}
          <ConfirmDialog
            open={dialog === "delete"}
            onOpenChange={(open) => setDialog(open ? "delete" : undefined)}
            title={`Delete ${app.name}?`}
            description="The task and its schedule are removed from Shaper. This cannot be undone."
            confirmLabel="Delete task"
            tone="danger"
            onConfirm={() => remove(client, app)}
          />
        </>
      ) : error ? null : (
        <p aria-busy="true">Loading…</p>
      )}
    </>
  );
}

function NewTask({ client }: { client: ViewProps["client"] }) {
  const [content, setContent] = useState(STARTER);
  const [naming, setNaming] = useState(false);
  const folders = useFolders(client, naming);
  return (
    <>
      <Header
        client={client}
        art={art.jobs}
        title="New task"
        crumbs={CRUMBS}
        actions={
          <Button disabled={!content.trim()} onClick={() => setNaming(true)}>
            Create task
          </Button>
        }
      />
      <Panel title="SQL">
        <div className="shx-code" style={codeHeight(content, 14)}>
          <SqlEditor
            label="Task SQL"
            value={content}
            onChange={setContent}
            onRun={() => setNaming(true)}
          />
        </div>
      </Panel>
      <p className="shx-hint">
        A statement ending in <code>::SCHEDULE</code> returns when the task runs
        next. Without one, Shaper runs the task once.
      </p>
      {naming ? (
        <FormDialog
          title="Create task"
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
              { type: "task", name, path, content },
            );
            notify.success("Task created");
            client.navigate(`/tasks/${encodeURIComponent(created.id)}`);
          }}
          onClose={() => setNaming(false)}
        />
      ) : null}
    </>
  );
}

export default function TaskView({ client, node, renderNode }: ViewProps) {
  const id = pageProps<{ id: string }>(node).id;
  return (
    <div className="shx">
      <Styles />
      {id ? (
        <Task client={client} renderNode={renderNode} id={id} />
      ) : (
        <NewTask client={client} />
      )}
    </div>
  );
}
