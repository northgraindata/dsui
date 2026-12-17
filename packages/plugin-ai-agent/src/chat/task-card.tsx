import { ui } from "./host-ui";
import { React } from "./react";
import {
  events,
  finished,
  procedure,
  type Summary,
  stale,
  type Task,
  type TaskDecision,
  taskDetail,
  useTaskRead,
} from "./task-data";
export const statusLabel = {
  queued: "Queued",
  running: "Running",
  waiting_for_input: "Needs input",
  paused: "Paused",
  succeeded: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
  pending: "Pending",
  skipped: "Skipped",
};
export const timestamp = (value: string) => new Date(value).toLocaleString();

function Question({
  decision,
  disabled,
  answer,
  autoModeAllowed,
}: {
  decision: TaskDecision;
  disabled: boolean;
  answer: (id: string) => void;
  autoModeAllowed: boolean;
}) {
  const { kind, access, expiresAt } = decision;
  const expired = expiresAt && Date.parse(expiresAt) <= Date.now();
  return (
    <section className="da-approval">
      <small>
        {
          {
            question: "Question",
            action: "Action approval",
            access: "Access request",
          }[kind]
        }{" "}
        · Plan {decision.planVersion}
      </small>
      <strong>{decision.prompt}</strong>
      {access && (
        <>
          <dl>
            <div>
              <dt>Action</dt>
              <dd>{access.target}</dd>
            </div>
            <div>
              <dt>Targets</dt>
              <dd>{access.resources.join(", ")}</dd>
            </div>
            <div>
              <dt>Effects</dt>
              <dd>{access.effects}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>{access.durationMinutes} minutes</dd>
            </div>
            <div>
              <dt>Revocation</dt>
              <dd>
                {access.revocable ? "Revoke in task details" : "Not revocable"}
              </dd>
            </div>
          </dl>
          {access.warning && <strong>{access.warning}</strong>}
        </>
      )}
      {expiresAt && (
        <small>
          {expired ? "Expired" : "Expires"} {timestamp(expiresAt)}
        </small>
      )}
      {decision.explanation && (
        <details>
          <summary>Explain the difference</summary>
          {decision.explanation}
        </details>
      )}
      <footer>
        {decision.choices.map((choice) => (
          <ui.Button
            key={choice.id}
            size="small"
            variant="secondary"
            disabled={
              disabled ||
              Boolean(expired) ||
              (kind === "access" &&
                !access &&
                choice.id !== "decline" &&
                choice.id !== "deny") ||
              (kind !== "question" &&
                choice.id === "task" &&
                (!access || !autoModeAllowed))
            }
            onClick={() => answer(choice.id)}
          >
            {choice.label}
          </ui.Button>
        ))}
      </footer>
      {kind !== "question" &&
        !autoModeAllowed &&
        decision.choices.some((c) => c.id === "task") && (
          <small>Full Access is disabled for this workspace.</small>
        )}
    </section>
  );
}

export function Progress({
  task,
  offline,
}: {
  task: Summary;
  offline: boolean;
}) {
  return (
    <div role="status">
      <header>
        <strong>{task.title}</strong>
        <span>
          <i
            className={`da-tool-dot ${task.state === "failed" ? "error" : task.state === "waiting_for_input" ? "waiting" : task.state === "succeeded" ? "completed" : ""}`}
          />
          {statusLabel[task.state]}
        </span>
      </header>
      <small>
        {task.stepsDone} of {task.stepsTotal} steps complete · Last update{" "}
        <time dateTime={task.updatedAt}>{timestamp(task.updatedAt)}</time>
      </small>
      {(offline || stale(task)) && (
        <p className="da-history-error">Status may be out of date</p>
      )}
      {task.currentStep && <p>{task.currentStep}</p>}
      {task.reason && <p>{task.reason}</p>}
      {task.nextAction && <p>Next · {task.nextAction}</p>}
      {task.fullAccessUntil && (
        <p>Full Access until {timestamp(task.fullAccessUntil)}</p>
      )}
    </div>
  );
}

function Evidence({ value }: { value: string }) {
  return /^(https?:\/\/|\/(?![/\\]))\S+$/i.test(value) ? (
    <a href={value} target="_blank" rel="noopener noreferrer">
      {value}
    </a>
  ) : (
    <p>{value}</p>
  );
}
const noPoll = () => false;
function Activity({ task }: { task: Task }) {
  const after = Math.max(0, task.lastSeq - 100);
  const read = React.useCallback(
    (signal: AbortSignal) =>
      procedure(
        "events",
        { taskId: task.taskId, after, limit: 100 },
        events,
        signal,
      ),
    [task.taskId, after],
  );
  const { data, error } = useTaskRead(read, noPoll);
  return (
    <div className="da-task-stack">
      {error && <p role="alert">{error.message}</p>}
      {!data && !error && "Loading activity…"}
      {data?.events.map((event) => (
        <div key={event.seq}>
          <small>{timestamp(event.at)}</small>
          <p>{event.message}</p>
        </div>
      ))}
      {data?.events.length === 0 && "No activity yet."}
    </div>
  );
}

type Mutation =
  | { id: "decide"; decisionId: string; choice: string; planVersion: number }
  | { id: "revoke"; grantId: string }
  | { id: "control"; command: "pause" | "resume" | "cancel" }
  | { id: "amend"; goal: string; steps: string[] };
type Actions = { disabled: boolean; submit: (mutation: Mutation) => void };
function Details({ task, disabled, submit }: { task: Task } & Actions) {
  const [activity, setActivity] = React.useState(false);
  return (
    <div className="da-task-stack">
      <div>
        <strong>Plan {task.planVersion}</strong>
        <p>{task.goal}</p>
        <small>
          {[...task.scope.serviceIds, ...task.scope.pluginIds].join(", ")}
        </small>
      </div>
      {task.steps.map((step, i) => (
        <div key={step.id}>
          <small>
            {i + 1} · {step.status}
          </small>
          <p>
            <strong>{step.title}</strong>
          </p>
          {step.summary && <p>{step.summary}</p>}
          {step.evidence.map((value, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: evidence strings have no IDs and render statelessly.
            <Evidence key={`evidence-${index}`} value={value} />
          ))}
        </div>
      ))}
      <div>
        <strong>Usage</strong>
        <p>
          {task.used.turns} of {task.budget.maxSteps} turns ·{" "}
          {task.used.minutes} of {task.budget.maxMinutes} min ·{" "}
          {task.used.tokens.toLocaleString()} of{" "}
          {task.budget.maxTokens.toLocaleString()} tokens
        </p>
      </div>
      {task.grants.length > 0 && <strong>Access grants</strong>}
      {task.grants.map((g) => {
        const status = g.revokedAt
          ? "Revoked"
          : g.usedAt && g.kind === "once"
            ? "Used"
            : Date.parse(g.expiresAt) <= Date.now() || finished(task)
              ? "Expired"
              : undefined;
        return (
          <div key={g.grantId}>
            <p>
              {g.kind === "task" ? "Full Access" : "One action"} · {g.summary}
            </p>
            <small>{status ?? `Expires ${timestamp(g.expiresAt)}`}</small>{" "}
            {!status && (
              <ui.Button
                size="small"
                variant="secondary"
                disabled={disabled}
                onClick={() => submit({ id: "revoke", grantId: g.grantId })}
              >
                Revoke
              </ui.Button>
            )}
          </div>
        );
      })}
      {task.operations.length > 0 && <strong>Operations</strong>}
      {task.operations.map((op) => (
        <div key={op.id}>
          <small>
            {op.status} · {timestamp(op.at)}
          </small>
          <p>{op.target}</p>
          <p>{op.summary}</p>
          {op.status === "unknown" && (
            <strong>Verify the result before retrying.</strong>
          )}
        </div>
      ))}
      {task.decisions
        .filter((d) => d.status !== "pending")
        .map((d) => (
          <div key={d.decisionId}>
            <small>
              {d.status} · Plan {d.planVersion}
            </small>
            <p>{d.prompt}</p>
            {d.choices.find((c) => c.id === d.answer)?.label ?? d.answer}
          </div>
        ))}
      <details onToggle={(e) => setActivity(e.currentTarget.open)}>
        <summary>Recent activity</summary>
        {activity && <Activity key={task.lastSeq} task={task} />}
      </details>
      {!finished(task) && (
        <details key={task.planVersion}>
          <summary>Edit plan</summary>
          <form
            className="da-task-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const goal = String(form.get("goal")).trim();
              const steps = String(form.get("steps"))
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean);
              if (goal && steps.length) submit({ id: "amend", goal, steps });
            }}
          >
            <label>
              Goal
              <textarea required name="goal" defaultValue={task.goal} />
            </label>
            <label>
              Steps, one per line
              <textarea
                name="steps"
                required
                rows={6}
                defaultValue={task.steps.map((step) => step.title).join("\n")}
              />
            </label>
            <p>Saving a new plan invalidates existing decisions and grants.</p>
            <ui.Button size="small" type="submit" disabled={disabled}>
              Save new plan
            </ui.Button>
          </form>
        </details>
      )}
    </div>
  );
}

export function TaskCard({
  task,
  refresh,
  offline,
  autoModeAllowed,
  select,
  openConversation,
}: {
  task: Task;
  refresh: () => void;
  offline: boolean;
  autoModeAllowed: boolean;
  select?: (id: string) => void;
  openConversation?: (id: string) => void;
}) {
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [received, setReceived] = React.useState<Task>();
  const [confirm, setConfirm] = React.useState(false);
  const lock = React.useRef(false);
  const submit = async ({ id, ...input }: Mutation) => {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError(undefined);
    try {
      setReceived(
        await procedure(id, { taskId: task.taskId, ...input }, taskDetail),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      refresh();
      lock.current = false;
      setPending(false);
    }
  };
  const current = received && received.lastSeq > task.lastSeq ? received : task;
  const { state, conversationId } = current;
  return (
    <article
      className="da-assistant-message da-task-stack"
      aria-label={current.title}
    >
      <Progress task={current} offline={offline} />
      {!finished(current) &&
        current.decisions
          .filter((d) => d.status === "pending")
          .map((d) => (
            <Question
              key={d.decisionId}
              decision={d}
              disabled={
                pending || offline || d.planVersion !== current.planVersion
              }
              autoModeAllowed={autoModeAllowed}
              answer={(choice) =>
                void submit({
                  id: "decide",
                  decisionId: d.decisionId,
                  choice,
                  planVersion: d.planVersion,
                })
              }
            />
          ))}
      <footer>
        {select && (
          <ui.Button
            size="small"
            variant="secondary"
            onClick={() => select(task.taskId)}
          >
            Show steps
          </ui.Button>
        )}
        {openConversation && conversationId && (
          <ui.Button
            size="small"
            variant="secondary"
            onClick={() => openConversation(conversationId)}
          >
            Open chat
          </ui.Button>
        )}
        {!finished(current) && (
          <>
            <ui.Button
              size="small"
              variant="secondary"
              disabled={pending}
              onClick={() =>
                void submit({
                  id: "control",
                  command: state === "paused" ? "resume" : "pause",
                })
              }
            >
              {state === "paused" ? "Resume" : "Pause"}
            </ui.Button>
            {confirm ? (
              <>
                <ui.Button
                  size="small"
                  disabled={pending}
                  onClick={() =>
                    void submit({ id: "control", command: "cancel" })
                  }
                >
                  Confirm cancellation
                </ui.Button>
                <ui.Button
                  size="small"
                  variant="ghost"
                  onClick={() => setConfirm(false)}
                >
                  Keep task
                </ui.Button>
              </>
            ) : (
              <ui.Button
                size="small"
                variant="ghost"
                disabled={pending}
                onClick={() => setConfirm(true)}
              >
                Cancel task
              </ui.Button>
            )}
          </>
        )}
      </footer>
      {pending && <small role="status">Sending…</small>}
      {error && (
        <p className="da-history-error" role="alert">
          {error}
        </p>
      )}
      {!select && (
        <Details task={current} disabled={pending || offline} submit={submit} />
      )}
    </article>
  );
}
