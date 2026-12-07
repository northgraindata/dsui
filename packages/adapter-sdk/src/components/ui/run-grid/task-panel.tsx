/* A task opens beside the run, so the grid and the selection stay. */
import { Dialog } from "@northgraindata/dsui-ui";
import { useEffect, useState } from "react";
import type { RunGridData, RunGridRun } from "../../primitives/run-grid";
import type { ComponentProps } from "../../runtime";
import { WorkbenchIcon } from "../icons";
import { clockDuration } from "../record-format";
import { elapsed, glyphOf } from "./model";
import { Pill, useStamp } from "./parts";

/** How often the log of a task still running is read again. */
const LIVE_MS = 5000;

/** Lines of a log shown at most; the newest matter, so older ones are cut. */
const MOST_LINES = 2000;
const ERROR = /\bERROR\b|\bFAIL(ED)?\b|Traceback|Exception/;

function useLog(
  client: ComponentProps["client"],
  resourceId: string | undefined,
  input: Record<string, unknown>,
  /** Whether the task is still writing it. */
  live: boolean,
) {
  const [lines, setLines] = useState<string[]>();
  const [error, setError] = useState<string>();
  const key = JSON.stringify(input);
  // Another task or try starts empty; a new read of the same one does not.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key stands for the task
  useEffect(() => {
    setLines(undefined);
    setError(undefined);
  }, [resourceId, key]);
  useEffect(() => {
    if (!resourceId) return;
    let active = true;
    const read = () =>
      client
        .executeResource({ resourceId, input: JSON.parse(key) })
        .then((value) => {
          if (!active) return;
          const entries = Array.isArray(value) ? value : [];
          setError(undefined);
          setLines(
            entries.flatMap((entry: { timestamp?: string; event?: string }) =>
              `${entry.timestamp ? `[${entry.timestamp}] ` : ""}${entry.event ?? ""}`.split(
                "\n",
              ),
            ),
          );
        })
        .catch((cause) => {
          if (active)
            setError(
              cause instanceof Error ? cause.message : "Could not read the log",
            );
        });
    void read();
    const timer = live ? setInterval(() => void read(), LIVE_MS) : undefined;
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [client, resourceId, key, live]);
  return { lines, error };
}

export function TaskPanel({
  client,
  data,
  run,
  taskId,
  logResourceId,
  action,
  onClose,
}: {
  client: ComponentProps["client"];
  data: RunGridData;
  run: RunGridRun;
  taskId: string;
  logResourceId?: string;
  action?: React.ReactNode;
  onClose: () => void;
}) {
  const stamp = useStamp();
  const task = data.tasks.find((item) => item.taskId === taskId);
  const cell = run.tasks[taskId];
  const attempted = Boolean(cell && cell.tryNumber > 0);
  const { lines, error } = useLog(
    client,
    attempted ? logResourceId : undefined,
    {
      ...data.record,
      dagRunId: run.dagRunId,
      taskId,
      mapIndex: cell?.mapIndex ?? -1,
      tryNumber: cell?.tryNumber ?? 0,
    },
    cell?.state === "running",
  );
  const cut = Math.max(0, (lines?.length ?? 0) - MOST_LINES);
  return (
    <Dialog.Root open onOpenChange={(open) => (open ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="dsui-rg-drawer-overlay" />
        <Dialog.Content
          className="dsui-rg-app dsui-rg-drawer"
          aria-describedby={undefined}
        >
          <header>
            <span className="dsui-rg-drawer-icon">
              <WorkbenchIcon name={glyphOf(task?.operator ?? "")} size={20} />
            </span>
            <div>
              <Dialog.Title>
                {task?.name ?? taskId}
                {cell?.mapped ? ` [${cell.mapIndex}]` : ""}
              </Dialog.Title>
              <p>
                Run of {stamp(run.startedAt)}
                {attempted
                  ? ` · try ${cell?.tryNumber}${cell?.maxTries ? ` of ${cell.maxTries + 1}` : ""}`
                  : ""}
                {cell?.mapped
                  ? ` · one of ${cell.mapped} mapped instances`
                  : ""}
              </p>
            </div>
            <Dialog.Close className="dsui-rg-drawer-close" aria-label="Close">
              <WorkbenchIcon name="close" size={16} />
            </Dialog.Close>
          </header>
          <div className="dsui-rg-drawer-bar">
            <Pill
              state={cell?.state ?? "none"}
              label={cell?.label ?? "Not run"}
            />
            {cell?.startedAt ? (
              <span>{clockDuration(elapsed(cell))}</span>
            ) : null}
            {cell?.pool ? <span>pool: {cell.pool}</span> : null}
            <span className="dsui-rg-grow" />
            {cell ? action : null}
          </div>
          <pre className="dsui-rg-log" data-dsui-scroll>
            {!attempted ? (
              <span>This task has not run, so it has no log.</span>
            ) : error ? (
              <span data-error="true">{error}</span>
            ) : !lines ? (
              <span>Loading the log…</span>
            ) : lines.length ? (
              <>
                {cut ? (
                  <span>
                    {cut.toLocaleString("en")} earlier lines not shown
                  </span>
                ) : null}
                {lines.slice(cut).map((line, index) => (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: a log only grows
                    key={index}
                    data-error={ERROR.test(line)}
                  >
                    {line}
                  </span>
                ))}
              </>
            ) : (
              <span>The log is empty.</span>
            )}
          </pre>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
