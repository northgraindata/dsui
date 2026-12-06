import type { ReactNode } from "react";
import { Strip } from "../shared/strip";
import { stamp } from "../shared/time";
import { type Run, type Status, statusNames, tones } from "./data";

export function State({ status, text }: { status: Status; text?: string }) {
  return (
    <span className="dxp-state" data-state={tones[status]}>
      {text ?? statusNames[status]}
    </span>
  );
}

export function RunStrip({ runs, label }: { runs: Run[]; label: string }) {
  return (
    <Strip
      className="dxp-strip"
      summary={`${label}, the last ${runs.length} runs`}
      marks={[...runs].reverse().map((run) => ({
        id: run.id,
        tone: tones[run.status],
        tip: (
          <>
            <strong>{statusNames[run.status]}</strong>
            <span>{stamp(run.at)}</span>
          </>
        ),
      }))}
    />
  );
}

export function Stats({
  items,
}: {
  items: { label: string; value: ReactNode; note?: string; warn?: boolean }[];
}) {
  return (
    <dl className="dxp-stats">
      {items.map((item) => (
        <div key={item.label} data-warn={item.warn || undefined}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          {item.note ? <small>{item.note}</small> : null}
        </div>
      ))}
    </dl>
  );
}
