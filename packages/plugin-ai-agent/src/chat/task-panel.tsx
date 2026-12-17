import { React } from "./react";
import { Progress, statusLabel, TaskCard, timestamp } from "./task-card";
import {
  finished,
  MissingProvider,
  procedure,
  type Summary,
  stale,
  taskDetail,
  taskList,
  useTaskRead,
} from "./task-data";

const live = (task: Summary) => !finished(task);
const anyLive = ({ tasks }: { tasks: Summary[] }) => tasks.some(live);
const never = () => false;
type Navigation = { autoModeAllowed: boolean; select: (id: string) => void };
function Failure({ error, refresh }: { error: Error; refresh: () => void }) {
  return (
    <div role="alert" className="da-history-error">
      {error.message}{" "}
      <button type="button" className="da-task-back" onClick={refresh}>
        Retry
      </button>
    </div>
  );
}

function Detail({
  taskId,
  summary,
  offline = false,
  autoModeAllowed,
  select,
  openConversation,
}: {
  taskId: string;
  summary?: Summary;
  offline?: boolean;
  autoModeAllowed: boolean;
  select?: (id: string) => void;
  openConversation?: (id: string) => void;
}) {
  const updated = summary?.updatedAt;
  const read = React.useCallback(
    (signal: AbortSignal) => {
      void updated;
      return procedure("detail", { taskId }, taskDetail, signal);
    },
    [taskId, updated],
  );
  const { data, error, refresh } = useTaskRead(read, summary ? never : live);
  return (
    <>
      {error && <Failure error={error} refresh={refresh} />}
      {data ? (
        <TaskCard
          task={data}
          refresh={refresh}
          offline={offline || Boolean(error)}
          autoModeAllowed={autoModeAllowed}
          select={select}
          openConversation={openConversation}
        />
      ) : summary ? (
        <Progress task={summary} offline={offline || Boolean(error)} />
      ) : (
        !error && <p role="status">Loading task…</p>
      )}
    </>
  );
}

export function ConversationTasks({
  conversationId,
  turn,
  ...nav
}: Navigation & { conversationId: string; turn: string }) {
  const read = React.useCallback(
    (signal: AbortSignal) => {
      void turn;
      return procedure("list", { conversationId }, taskList, signal);
    },
    [conversationId, turn],
  );
  const { data, error, refresh } = useTaskRead(read, anyLive);
  if (error instanceof MissingProvider) return null;
  return (
    <>
      {error && <Failure error={error} refresh={refresh} />}
      {data?.tasks
        .filter((t) => t.conversationId === conversationId)
        .map((t) =>
          finished(t) ? (
            <article
              className="da-assistant-message da-task-stack"
              key={t.taskId}
            >
              <Progress task={t} offline={Boolean(error)} />
              <button
                type="button"
                className="da-task-back"
                onClick={() => nav.select(t.taskId)}
              >
                Show steps
              </button>
            </article>
          ) : (
            <Detail
              key={t.taskId}
              taskId={t.taskId}
              summary={t}
              offline={Boolean(error)}
              {...nav}
            />
          ),
        )}
    </>
  );
}
const list = (signal: AbortSignal) => procedure("list", {}, taskList, signal);
function TaskList({ select }: Pick<Navigation, "select">) {
  const { data, error, refresh } = useTaskRead(list, anyLive);
  return (
    <>
      {error && <Failure error={error} refresh={refresh} />}
      {!data && !error && <p role="status">Loading tasks…</p>}
      {data?.tasks.length === 0 && <p className="da-muted">No tasks yet.</p>}
      {data?.tasks.map((task) => (
        <button
          type="button"
          className="da-workspace-option"
          key={task.taskId}
          onClick={() => select(task.taskId)}
        >
          <span>
            <strong>{task.title}</strong>
            <small>
              {statusLabel[task.state]} · {task.stepsDone} of {task.stepsTotal}{" "}
              steps
              {task.pendingDecisions > 0 &&
                ` · ${task.pendingDecisions} pending`}
            </small>
            <small>{task.currentStep ?? task.reason}</small>
            <small>
              {stale(task) || error ? "Status may be out of date · " : ""}
              {timestamp(task.updatedAt)}
            </small>
          </span>
        </button>
      ))}
    </>
  );
}

export function TaskPanel({
  taskId,
  select,
  autoModeAllowed,
  openConversation,
}: {
  taskId: string;
  select: (id?: string) => void;
  autoModeAllowed: boolean;
  openConversation: (id: string) => void;
}) {
  return (
    <div className="da-scroll">
      <div className="da-task-stack">
        <header>
          <h3>{taskId ? "Task details" : "Tasks"}</h3>
          <button
            className="da-task-back"
            type="button"
            onClick={() => select(taskId ? "" : undefined)}
          >
            {taskId ? "All tasks" : "Back to chat"}
          </button>
        </header>
        {taskId ? (
          <Detail
            taskId={taskId}
            autoModeAllowed={autoModeAllowed}
            openConversation={openConversation}
          />
        ) : (
          <TaskList select={select} />
        )}
      </div>
    </div>
  );
}
