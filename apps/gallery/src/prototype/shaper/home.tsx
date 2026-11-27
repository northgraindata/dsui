/* Overview: what is failing, what runs next and what changed. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import {
  Calm,
  FAILURES_SHOWN,
  FailingNow,
  type Failure,
} from "../shared/failures";
import { Row } from "../shared/row";
import { clock, dayLabel, stamp } from "../shared/time";
import { go, IconButton, Panel } from "../shared/ui";
import { hasUser } from "./access";
import {
  dashboards,
  failingTasks,
  statementsOf,
  type Task,
  tasks,
} from "./data";
import { dashboardPath, duration, Header, Shared, taskPath } from "./parts";
import { RunDialog } from "./run-now";

const SHOWN = 6;

const failureOf = (task: Task, run: () => void): Failure => ({
  id: task.id,
  title: task.name,
  streak: 0,
  cause: statementsOf(task.content)[0]?.split("\n")[0] ?? "",
  detail: (
    <>
      <em>{task.path}</em> · failed {task.lastRun ? stamp(task.lastRun.at) : ""}{" "}
      after {duration(task.lastRun?.ms ?? 0)}
    </>
  ),
  strip: null,
  actions: (
    <>
      <IconButton
        icon="external"
        label={`Open ${task.name}`}
        onClick={() => go(taskPath(task.id))}
      />
      {hasUser ? (
        <IconButton icon="play" label={`Run ${task.name} now`} onClick={run} />
      ) : null}
    </>
  ),
  log: task.content.split("\n"),
});

export function Home() {
  const [running, setRunning] = useState<Task>();
  const upcoming = tasks
    .filter((task) => task.nextRun)
    .sort((a, b) => Number(a.nextRun) - Number(b.nextRun))
    .slice(0, SHOWN);
  const changed = [...dashboards]
    .sort((a, b) => Number(b.updated) - Number(a.updated))
    .slice(0, SHOWN);
  const never = tasks.filter((task) => !task.lastRun && !task.nextRun).length;
  return (
    <>
      <Header
        art="home"
        title="Overview"
        meta={
          <>
            <button
              type="button"
              className="ax-link"
              onClick={() => go("/dashboards")}
            >
              {dashboards.length} dashboards
            </button>
            <button
              type="button"
              className="ax-link"
              onClick={() => go("/tasks")}
            >
              {tasks.length} tasks
            </button>
          </>
        }
        actions={
          <Button onClick={() => go("/dashboards/new")}>New dashboard</Button>
        }
      />
      {failingTasks.length ? (
        <FailingNow
          total={failingTasks.length}
          failures={failingTasks
            .slice(0, FAILURES_SHOWN)
            .map((task) => failureOf(task, () => setRunning(task)))}
          all={{
            label: `Show all ${failingTasks.length} failures`,
            path: "/tasks?state=failed",
          }}
          also={
            never
              ? [
                  {
                    label: `${never} ${never === 1 ? "task has" : "tasks have"} never run`,
                    path: "/tasks?state=never",
                  },
                ]
              : []
          }
        />
      ) : (
        <Calm
          title="Nothing is failing"
          text="The latest run of every task succeeded."
          action={{ label: "See all tasks", path: "/tasks" }}
        />
      )}
      <div className="sx-columns">
        <Panel title="Up next" flush>
          <div className="ax-table sx-next" data-dsui-scroll>
            {upcoming.map((task) => (
              <Row key={task.id} to={taskPath(task.id)}>
                <span className="sx-when">
                  <strong>{clock(task.nextRun as Date)}</strong>
                  <small>{dayLabel(task.nextRun as Date)}</small>
                </span>
                <span className="sx-two">
                  <strong>{task.name}</strong>
                  <small>{task.path}</small>
                </span>
              </Row>
            ))}
          </div>
        </Panel>
        <Panel title="Recently changed" flush>
          <div className="ax-table sx-changed" data-dsui-scroll>
            {changed.map((item) => (
              <Row key={item.id} to={dashboardPath(item.id)}>
                <span className="sx-two">
                  <strong>{item.name}</strong>
                  <small>
                    {item.path} · {item.updatedBy}
                  </small>
                </span>
                {item.visibility === "private" ? (
                  <span />
                ) : (
                  <Shared visibility={item.visibility} />
                )}
                <small>{stamp(item.updated)}</small>
              </Row>
            ))}
          </div>
        </Panel>
      </div>
      {running ? (
        <RunDialog task={running} onClose={() => setRunning(undefined)} />
      ) : null}
    </>
  );
}
