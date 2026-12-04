import { Strip } from "../shared/strip";
import { dayLabel } from "../shared/time";
import { type Component, days, type Status, statusNames } from "./data";

/* The names the shared styles color by. */
export const tones: Record<Status, string> = {
  operational: "success",
  maintenance: "running",
  degraded: "up_for_retry",
  "partial-outage": "upstream_failed",
  "major-outage": "failed",
  unknown: "none",
};

export function State({ status, text }: { status: Status; text?: string }) {
  return (
    <span className="stp-state" data-state={tones[status]}>
      {text ?? statusNames[status]}
    </span>
  );
}

export function Days({ component }: { component: Component }) {
  return (
    <Strip
      className="stp-days"
      summary={`${component.name}, last 90 days`}
      marks={days(component).map((day) => ({
        id: day.id,
        tone: tones[day.status],
        tip: (
          <>
            <strong>{statusNames[day.status]}</strong>
            <span>{dayLabel(day.at)}</span>
          </>
        ),
      }))}
    />
  );
}
