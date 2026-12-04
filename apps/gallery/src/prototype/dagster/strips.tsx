/* A job's recent runs and a schedule's or sensor's recent ticks. */
import { Strip } from "../shared/strip";
import { hms, stampSeconds } from "../shared/time";
import type { Tick } from "./ops";
import { duration, type Run } from "./runs";
import { runStates, tickStates } from "./states";

const SHOWN = 14;

export function RunStrip({ runs }: { runs: readonly Run[] }) {
  // `runs` arrives newest first.
  const shown = runs.slice(0, SHOWN).reverse();
  const latest = shown.at(-1);
  const failed = shown.filter((run) => run.status === "FAILURE").length;
  return (
    <Strip
      empty="No runs"
      summary={
        latest
          ? `Last ${shown.length} runs: ${failed} failed. Latest ${runStates[latest.status][0].toLowerCase()}, ${stampSeconds(latest.created)}`
          : "No runs"
      }
      marks={shown.map((run) => ({
        id: run.id,
        tone: runStates[run.status][1],
        tip: (
          <>
            <strong>{runStates[run.status][0]}</strong>
            <span>{stampSeconds(run.created)}</span>
            <span>{hms(duration(run))}</span>
          </>
        ),
      }))}
    />
  );
}

export function TickStrip({
  ticks,
  count = 24,
}: {
  ticks: readonly Tick[];
  count?: number;
}) {
  const shown = ticks.slice(0, count).reverse();
  const failed = shown.filter((tick) => tick.status === "FAILURE").length;
  return (
    <Strip
      className="dx-ticks"
      summary={`Last ${shown.length} ticks: ${failed} failed`}
      marks={shown.map((tick) => ({
        id: tick.at.getTime(),
        tone: tickStates[tick.status][1],
        tip: (
          <>
            <strong>{tickStates[tick.status][0]}</strong>
            <span>{stampSeconds(tick.at)}</span>
            {tick.skipReason ? <span>{tick.skipReason}</span> : null}
            {tick.error ? <span>{tick.error.split(": ").at(-1)}</span> : null}
            {tick.runs.length ? <span>Run {tick.runs[0]?.id}</span> : null}
          </>
        ),
      }))}
    />
  );
}
