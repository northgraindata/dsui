/** Runs across, tasks down, as in Airflow's grid. */
import { type CSSProperties, useState } from "react";
import type { RunGridData, RunGridRun } from "../../primitives/run-grid";
import { WorkbenchIcon } from "../icons";
import { clockDuration } from "../record-format";
import { elapsed, glyphOf, labelledColumns } from "./model";
import { Pill, useStamp, useTip } from "./parts";

const showNewest = (element: HTMLDivElement | null) => {
  if (element) element.scrollLeft = element.scrollWidth;
};

export function Grid({
  data,
  selected,
  onRun,
  onTask,
}: {
  data: RunGridData;
  selected: RunGridRun;
  onRun: (run: RunGridRun) => void;
  onTask: (run: RunGridRun, taskId: string) => void;
}) {
  const stamp = useStamp();
  const tip = useTip();
  const [hovered, setHovered] = useState<number>();
  const [traced, setTraced] = useState<string>();
  const { runs, tasks } = data;
  // Only states on screen are explained, in the tool's own order.
  const present = data.states.filter(({ state }) =>
    runs.some((run) =>
      tasks.some((task) => (run.tasks[task.taskId]?.state ?? "none") === state),
    ),
  );
  const longest = Math.max(0, ...runs.map((run) => elapsed(run))) / 1000;
  // The scale ends on a whole minute, so its middle is easy to read.
  const top = Math.max(120, Math.ceil(longest / 120) * 120);
  const chosen = runs.indexOf(selected);
  const labels = labelledColumns(runs.length, chosen, hovered);
  const mark = (index: number) => ({
    "data-selected": index === chosen || undefined,
    "data-hovered": index === hovered || undefined,
  });
  const point = (index?: number) => {
    setHovered(index);
    if (index === undefined) tip.hide();
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: clears the hover highlight
    <div
      className="dsui-rg-grid-scroll"
      data-dsui-scroll
      ref={showNewest}
      onMouseLeave={() => point()}
    >
      <div
        className="dsui-rg-grid"
        data-traced={traced}
        style={{ "--dsui-rg-runs": runs.length } as CSSProperties}
      >
        <span className="dsui-rg-grid-corner" />
        {runs.map((run, index) => (
          <span
            className="dsui-rg-grid-time"
            key={run.dagRunId}
            {...mark(index)}
          >
            {labels.includes(index) ? (
              <time
                data-edge={
                  index > runs.length - 5
                    ? "end"
                    : index < 4
                      ? "start"
                      : undefined
                }
                dateTime={run.startedAt}
              >
                {stamp(run.startedAt)}
              </time>
            ) : null}
          </span>
        ))}
        <span className="dsui-rg-grid-corner dsui-rg-grid-axis">
          <b>Duration</b>
          <span>
            <i>{clockDuration(top * 1000)}</i>
            <i>{clockDuration((top / 2) * 1000)}</i>
            <i>{clockDuration(0)}</i>
          </span>
        </span>
        {runs.map((run, index) => (
          <button
            type="button"
            key={run.dagRunId}
            className="dsui-rg-grid-bar"
            aria-pressed={index === chosen}
            aria-label={`Run ${stamp(run.startedAt)}, ${run.label}, ${clockDuration(elapsed(run))}`}
            onClick={() => onRun(run)}
            onFocus={() => setHovered(index)}
            onMouseEnter={(event) => {
              point(index);
              tip.show(
                event,
                <>
                  <Pill state={run.state} label={run.label} />
                  <dl>
                    <dt>Started</dt>
                    <dd>{stamp(run.startedAt)}</dd>
                    <dt>
                      {run.state === "running" ? "Running for" : "Duration"}
                    </dt>
                    <dd>{clockDuration(elapsed(run))}</dd>
                  </dl>
                </>,
              );
            }}
            onMouseLeave={tip.hide}
            {...mark(index)}
          >
            <i
              data-state={run.state}
              style={{ height: `${(elapsed(run) / 1000 / top) * 100}%` }}
            />
          </button>
        ))}
        {tasks.map((task) => (
          <div className="dsui-rg-grid-line" key={task.taskId}>
            <span
              className="dsui-rg-grid-corner dsui-rg-grid-label"
              title={task.name}
            >
              <WorkbenchIcon name={glyphOf(task.operator)} size={13} />
              {task.name}
            </span>
            {runs.map((run, index) => {
              const cell = run.tasks[task.taskId];
              const state = cell?.state ?? "none";
              const label =
                cell?.label ??
                data.states.find((item) => item.state === "none")?.label ??
                "Not run";
              return (
                <button
                  type="button"
                  key={run.dagRunId}
                  className="dsui-rg-cell"
                  tabIndex={index === chosen ? 0 : -1}
                  aria-label={`${task.name}, ${stamp(run.startedAt)}, ${label}`}
                  onClick={() => onTask(run, task.taskId)}
                  onMouseEnter={(event) => {
                    point(index);
                    tip.show(
                      event,
                      <>
                        <strong>{task.name}</strong>
                        <Pill state={state} label={label} />
                        <dl>
                          {cell?.startedAt ? (
                            <>
                              <dt>Started</dt>
                              <dd>{stamp(cell.startedAt)}</dd>
                              <dt>Duration</dt>
                              <dd>{clockDuration(elapsed(cell))}</dd>
                            </>
                          ) : (
                            <>
                              <dt>Run of</dt>
                              <dd>{stamp(run.startedAt)}</dd>
                            </>
                          )}
                          {cell?.mapped ? (
                            <>
                              <dt>Mapped</dt>
                              <dd>{cell.mapped} instances</dd>
                            </>
                          ) : null}
                        </dl>
                      </>,
                    );
                  }}
                  onMouseLeave={tip.hide}
                  {...mark(index)}
                >
                  <i className="dsui-rg-cell-mark" data-state={state} />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <ul className="dsui-rg-grid-legend" aria-label="Task states in this grid">
        {present.map(({ state, label }) => (
          <li
            key={state}
            onMouseEnter={() => setTraced(state)}
            onMouseLeave={() => setTraced(undefined)}
          >
            <span className="dsui-rg-cell-mark" data-state={state} />
            {label}
          </li>
        ))}
      </ul>
      {tip.node}
    </div>
  );
}
