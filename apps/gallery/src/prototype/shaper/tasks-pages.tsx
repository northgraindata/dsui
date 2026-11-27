/* Tasks: the list, and one task with its schedule, SQL and Run now. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Editor } from "../shared/editor";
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
import { Act, go, IconButton, Panel } from "../shared/ui";
import { hasUser, NEEDS_USER } from "./access";
import { scheduleOf, type Task, tasks } from "./data";
import {
  Dot,
  duration,
  Field,
  FormDialog,
  Header,
  Pill,
  taskPath,
  taskState,
  UserButton,
} from "./parts";
import { RunDialog } from "./run-now";

type State = "all" | "failed" | "scheduled" | "never";

const inState: Record<State, (task: Task) => boolean> = {
  all: () => true,
  failed: (task) => task.lastRun?.ok === false,
  scheduled: (task) => Boolean(task.nextRun),
  never: (task) => !task.lastRun && !task.nextRun,
};

/** Failures first, then the ones that run soonest. */
const urgency = (task: Task) =>
  task.lastRun?.ok === false ? 0 : task.nextRun ? Number(task.nextRun) : 9e15;

export function Tasks({ query }: { query: URLSearchParams }) {
  const wanted = query.get("state");
  const [filters, setFilters] = useRemembered(`sx:tasks:${wanted ?? ""}`, {
    state: (wanted === "failed" || wanted === "never"
      ? wanted
      : "all") as State,
    folder: "",
    text: "",
  });
  const [running, setRunning] = useState<Task>();
  const rows = tasks
    .filter(
      (task) =>
        inState[filters.state](task) &&
        (!filters.folder || task.path.startsWith(filters.folder)) &&
        task.name.toLowerCase().includes(filters.text.toLowerCase()),
    )
    .sort((a, b) => urgency(a) - urgency(b));
  const { visible, pager } = usePages(
    "sx:tasks",
    rows,
    JSON.stringify(filters),
  );
  return (
    <>
      <Header
        art="jobs"
        title="Tasks"
        actions={<Button onClick={() => go("/tasks/new")}>New task</Button>}
      />
      <Toolbar>
        <Segments<State>
          label="State"
          value={filters.state}
          onChange={(state) => setFilters({ ...filters, state })}
          options={(
            [
              ["all", "All", undefined],
              ["failed", "Failing", "failed"],
              ["scheduled", "Scheduled", "scheduled"],
              ["never", "Never run", "none"],
            ] as const
          ).map(([value, label, tone]) => ({
            value,
            label,
            tone,
            count: tasks.filter(inState[value]).length,
          }))}
        />
        <Search
          label="Search tasks"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="All folders"
          value={filters.folder}
          options={unique(tasks.map((task) => task.path))}
          onChange={(folder) => setFilters({ ...filters, folder })}
        />
      </Toolbar>
      <Panel flush>
        <div className="ax-table sx-tasks" data-dsui-scroll>
          <div className="ax-thead">
            <span />
            <span>Task</span>
            <span>Last run</span>
            <span>Took</span>
            <span>Next run</span>
            <span />
          </div>
          {visible.map((task) => (
            <Row key={task.id} to={taskPath(task.id)}>
              <Dot task={task} />
              <span className="sx-two">
                <strong>{task.name}</strong>
                <small>{task.path}</small>
              </span>
              <span>{task.lastRun ? stamp(task.lastRun.at) : "never"}</span>
              <span>{task.lastRun ? duration(task.lastRun.ms) : ""}</span>
              <span>
                {task.nextRun ? stamp(task.nextRun) : "not scheduled"}
              </span>
              <RowControls>
                {hasUser ? (
                  <IconButton
                    icon="play"
                    label={`Run ${task.name} now`}
                    onClick={() => setRunning(task)}
                  />
                ) : null}
                <Act
                  iconOnly
                  icon="trash"
                  label="Delete task"
                  title={`Delete ${task.name}?`}
                  description="The task and its schedule are removed from Shaper. This cannot be undone."
                />
              </RowControls>
            </Row>
          ))}
        </div>
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => setFilters({ state: "all", folder: "", text: "" })}
          />
        )}
      </Panel>
      {running ? (
        <RunDialog task={running} onClose={() => setRunning(undefined)} />
      ) : null}
    </>
  );
}

export function TaskPage({ task }: { task: Task }) {
  const [saved, setSaved] = useState(task.content);
  const [content, setContent] = useState(task.content);
  const [editing, setEditing] = useState(false);
  const [running, setRunning] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [label, tone] = taskState(task);
  const schedule = scheduleOf(saved);
  const run = () => (hasUser ? setRunning(true) : undefined);
  return (
    <>
      <Header
        art="jobs"
        title={task.name}
        crumbs={[["Tasks", "/tasks"]]}
        meta={
          <>
            <Pill tone={tone} label={label} />
            <span>{task.path}</span>
            <span>
              Changed {stamp(task.updated)} by {task.updatedBy}
            </span>
          </>
        }
        actions={
          <>
            <UserButton
              icon="play"
              label="Run now"
              variant="default"
              onClick={run}
            />
            <IconButton
              icon="edit"
              label="Rename task"
              onClick={() => setRenaming(true)}
            />
            <Act
              iconOnly
              icon="trash"
              label="Delete task"
              title={`Delete ${task.name}?`}
              description="The task and its schedule are removed from Shaper. This cannot be undone."
            />
          </>
        }
      />
      <div className="sx-facts">
        <div data-failed={task.lastRun?.ok === false}>
          <span>Last run</span>
          <strong>
            {task.lastRun ? stampSeconds(task.lastRun.at) : "Never"}
          </strong>
          <small>
            {task.lastRun
              ? `${label} after ${duration(task.lastRun.ms)}`
              : "No scheduled run yet"}
          </small>
        </div>
        <div>
          <span>Next run</span>
          <strong>
            {task.nextRun ? stampSeconds(task.nextRun) : "Not scheduled"}
          </strong>
          <small>
            {schedule
              ? "From the ::SCHEDULE statement"
              : "Add a ::SCHEDULE statement to run it again"}
          </small>
        </div>
        <div className="sx-schedule">
          <span>Schedule</span>
          <code title={schedule}>{schedule ?? "none"}</code>
        </div>
      </div>
      {task.lastRun?.ok === false ? (
        <div className="sx-notice" role="note">
          <span>
            <strong>Shaper does not keep the error of a scheduled run.</strong>{" "}
            {hasUser
              ? "Run the task now to see which statement fails and why."
              : "Running it now would show the error, but needs a Shaper user in the connection."}
          </span>
          {hasUser ? (
            <Button variant="secondary" size="small" onClick={run}>
              Run now
            </Button>
          ) : null}
        </div>
      ) : null}
      <Panel
        title="SQL"
        aside={
          editing ? (
            <span className="sx-actions">
              <Button
                variant="ghost"
                size="small"
                onClick={() => {
                  setContent(saved);
                  setEditing(false);
                }}
              >
                Discard
              </Button>
              <Button
                size="small"
                disabled={content === saved || !content.trim()}
                onClick={() => {
                  setSaved(content);
                  setEditing(false);
                }}
              >
                Save
              </Button>
            </span>
          ) : (
            <Button
              variant="secondary"
              size="small"
              onClick={() => setEditing(true)}
            >
              Edit
            </Button>
          )
        }
        flush
      >
        {editing ? (
          <Editor
            label="Task SQL"
            value={content}
            onChange={setContent}
            onRun={run}
            rows={10}
          />
        ) : (
          <Source name="task.sql" text={saved} />
        )}
      </Panel>
      {hasUser ? null : (
        <p className="ax-muted">Run now: {NEEDS_USER.toLowerCase()}</p>
      )}
      {running ? (
        <RunDialog
          task={task}
          content={content}
          onClose={() => setRunning(false)}
        />
      ) : null}
      {renaming ? (
        <FormDialog
          title="Rename task"
          confirm="Rename"
          done="Task renamed"
          onClose={() => setRenaming(false)}
        >
          <Field label="Name" initial={task.name} />
        </FormDialog>
      ) : null}
    </>
  );
}

const starter = `SELECT date_trunc('hour', now() + INTERVAL '1 hour')::TIMESTAMP::SCHEDULE;

SELECT count(*) FROM orders;`;

export function NewTask() {
  const [content, setContent] = useState(starter);
  const [name, setName] = useState(false);
  return (
    <>
      <Header
        art="jobs"
        title="New task"
        crumbs={[["Tasks", "/tasks"]]}
        actions={
          <Button disabled={!content.trim()} onClick={() => setName(true)}>
            Create task
          </Button>
        }
      />
      <Panel title="SQL" flush>
        <Editor
          label="Task SQL"
          value={content}
          onChange={setContent}
          onRun={() => setName(true)}
          rows={14}
        />
      </Panel>
      <p className="ax-muted">
        A statement ending in <code>::SCHEDULE</code> returns when the task runs
        next. Without one, Shaper runs the task once.
      </p>
      {name ? (
        <FormDialog
          title="Create task"
          confirm="Create"
          done="Task created"
          onClose={() => setName(false)}
        >
          <Field label="Name" />
          <Field label="Folder" initial="/" />
        </FormDialog>
      ) : null}
    </>
  );
}
