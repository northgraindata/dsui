/* The chosen run: its tasks on a timeline, or as a graph. */
import type { CSSProperties } from "react";
import type { RunGridData, RunGridRun } from "../../primitives/run-grid";
import { WorkbenchIcon } from "../icons";
import { clockDuration } from "../record-format";
import { elapsed, glyphOf, graphLayout, NODE, offset, tickStep } from "./model";
import { Pill, useStamp, useTip } from "./parts";

/** The ticks share the bars' scale, so a bar's length can be read off them. */
export function Timeline({
  data,
  run,
  onTask,
}: {
  data: RunGridData;
  run: RunGridRun;
  onTask: (taskId: string) => void;
}) {
  const stamp = useStamp();
  const tip = useTip();
  const spans = data.tasks.map((task) => {
    const cell = run.tasks[task.taskId];
    const start = cell?.startedAt ? offset(run, cell.startedAt) / 1000 : 0;
    return { task, cell, start, seconds: cell ? elapsed(cell) / 1000 : 0 };
  });
  const seconds = Math.max(
    elapsed(run) / 1000,
    ...spans.map((span) => span.start + span.seconds),
  );
  const step = tickStep(seconds);
  // The axis ends on a tick.
  const total = Math.max(1, Math.ceil(seconds / step)) * step;
  return (
    <div
      className="dsui-rg-gantt"
      style={{ "--dsui-rg-tick": `${(step / total) * 100}%` } as CSSProperties}
    >
      <div className="dsui-rg-gantt-axis" aria-hidden="true">
        <span />
        <span>
          {Array.from(
            { length: total / step + 1 },
            (_, index) => index * step,
          ).map((second) => (
            <i key={second} style={{ left: `${(second / total) * 100}%` }}>
              {clockDuration(second * 1000)}
            </i>
          ))}
        </span>
        <span />
      </div>
      {spans.map(({ task, cell, start, seconds: took }) => {
        const timed = Boolean(cell?.startedAt);
        const label = cell?.label ?? "Not run";
        return (
          <button
            type="button"
            key={task.taskId}
            onClick={() => onTask(task.taskId)}
            onMouseLeave={tip.hide}
            onMouseEnter={(event) =>
              tip.show(
                event,
                <>
                  <strong>{task.name}</strong>
                  <Pill state={cell?.state ?? "none"} label={label} />
                  {cell && timed ? (
                    <dl>
                      <dt>Started</dt>
                      <dd>{stamp(cell.startedAt)}</dd>
                      {cell.endedAt ? (
                        <>
                          <dt>Ended</dt>
                          <dd>{stamp(cell.endedAt)}</dd>
                        </>
                      ) : null}
                      <dt>Duration</dt>
                      <dd>{clockDuration(took * 1000)}</dd>
                    </dl>
                  ) : null}
                </>,
              )
            }
          >
            <span title={task.name}>{task.name}</span>
            <i>
              {timed ? (
                <b
                  data-state={cell?.state}
                  style={{
                    left: `${(start / total) * 100}%`,
                    width: `${(Math.min(took, total - start) / total) * 100}%`,
                  }}
                />
              ) : null}
            </i>
            <small data-timed={timed}>
              {timed ? clockDuration(took * 1000) : label.toLowerCase()}
            </small>
          </button>
        );
      })}
      {tip.node}
    </div>
  );
}

export function Graph({
  data,
  run,
  onTask,
}: {
  data: RunGridData;
  run: RunGridRun;
  onTask: (taskId: string) => void;
}) {
  const { places, width, height } = graphLayout(data.tasks);
  const at = (id: string) => places.get(id) ?? { x: 0, y: 0 };
  const middle = NODE.height / 2;
  return (
    <div className="dsui-rg-graph-scroll" data-dsui-scroll>
      <div className="dsui-rg-graph" style={{ width, height }}>
        <svg width={width} height={height} aria-hidden="true">
          {data.tasks.flatMap((task) =>
            task.upstream.map((from) => {
              const a = at(from);
              const b = at(task.taskId);
              return (
                <path
                  key={`${from}>${task.taskId}`}
                  d={`M${a.x + NODE.width} ${a.y + middle} C ${a.x + NODE.width + 20} ${a.y + middle}, ${b.x - 20} ${b.y + middle}, ${b.x} ${b.y + middle}`}
                />
              );
            }),
          )}
        </svg>
        {data.tasks.map((task) => {
          const cell = run.tasks[task.taskId];
          const state = cell?.state ?? "none";
          return (
            <button
              type="button"
              key={task.taskId}
              className="dsui-rg-node"
              data-state={state}
              style={{ left: at(task.taskId).x, top: at(task.taskId).y }}
              onClick={() => onTask(task.taskId)}
            >
              <span>
                <WorkbenchIcon name={glyphOf(task.operator)} size={16} />
              </span>
              <strong title={task.name}>{task.name}</strong>
              <small>
                {cell?.label ?? "Not run"}
                {cell?.startedAt ? ` · ${clockDuration(elapsed(cell))}` : ""}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
