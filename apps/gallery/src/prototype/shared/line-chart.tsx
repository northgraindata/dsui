/*
 * A live series as a line, drawn like the bar plot: a scale on the left, the
 * span below, one accent color and one tooltip. It flows as time passes.
 */
import { type MouseEvent, useEffect, useState } from "react";
import "./line-chart.css";

export interface LinePoint {
  /** Milliseconds since the epoch. */
  time: number;
  value: number;
}

/** The clock, a few times a second, or once a reading for reduced motion. */
function useNow(interval: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setInterval(
      () => setNow(Date.now()),
      still ? Math.max(interval, 2000) : interval,
    );
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}

const SAMPLES = 120;

/** A round number above the highest value, so the scale stays still. */
function ceiling(value: number) {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return Math.ceil((value * 1.15) / step) * step;
}

export function LineChart({
  read,
  span,
  show,
  stamp,
  label,
  max,
  limit,
}: {
  /** The value at a moment, or NaN where nothing was recorded. */
  read: (time: number, now: number) => number;
  /** Milliseconds shown. */
  span: number;
  show: (value: number) => string;
  stamp: (time: number) => string;
  label: string;
  /** A fixed top of the scale, such as 100 for a percentage. */
  max?: number;
  limit?: { value: number; label: string };
}) {
  const now = useNow(100);
  const [hover, setHover] = useState<number>();
  const step = span / SAMPLES;
  // Samples sit on fixed moments, so a value never changes as it moves left.
  const first = Math.ceil((now - span) / step) * step;
  const points: LinePoint[] = [];
  for (let time = first; time < now; time += step)
    points.push({ time, value: read(time, now) });
  points.push({ time: now, value: read(now, now) });
  const known = points.filter((point) => Number.isFinite(point.value));
  if (!known.length)
    return (
      <p className="lc-empty">
        No readings yet. The first ones arrive within a minute.
      </p>
    );

  const top =
    max ??
    ceiling(Math.max(limit?.value ?? 0, ...known.map((point) => point.value)));
  const x = (time: number) => ((time - (now - span)) / span) * 100;
  const y = (value: number) => 100 - (Math.min(value, top) / top) * 100;
  const line = known
    .map(
      (point, index) =>
        `${index ? "L" : "M"}${x(point.time).toFixed(3)} ${y(point.value).toFixed(2)}`,
    )
    .join(" ");
  const latest = known.at(-1) as LinePoint;
  const shown = hover === undefined ? undefined : nearest(known, hover);
  const over = limit !== undefined && latest.value >= limit.value;

  function point(event: MouseEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setHover(now - span + ((event.clientX - box.left) / box.width) * span);
  }

  return (
    <figure className="lc" data-over={over}>
      <div className="lc-body">
        <div className="lc-scale" aria-hidden="true">
          <small>{show(top)}</small>
          <small>{show(top / 2)}</small>
          <small>{show(0)}</small>
        </div>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: hover only; the label says the latest value */}
        <div
          className="lc-area"
          onMouseMove={point}
          onMouseLeave={() => setHover(undefined)}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            role="img"
            aria-label={`${label}, now ${show(latest.value)}`}
          >
            <defs>
              <linearGradient id="lc-fill" x1="0" x2="0" y1="0" y2="1">
                <stop
                  offset="0"
                  stopColor="var(--color-accent)"
                  stopOpacity="0.45"
                />
                <stop
                  offset="1"
                  stopColor="var(--color-accent)"
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>
            <path
              d={`${line} L${x(latest.time)} 100 L${x(known[0]?.time ?? 0)} 100 Z`}
              fill="url(#lc-fill)"
            />
            <path className="lc-line" d={line} />
          </svg>
          {limit ? (
            <span className="lc-limit" style={{ top: `${y(limit.value)}%` }}>
              <em>{limit.label}</em>
            </span>
          ) : null}
          <i
            className="lc-dot"
            style={{ left: "100%", top: `${y(latest.value)}%` }}
          />
          {shown ? (
            <>
              <span
                className="lc-cursor"
                style={{ left: `${x(shown.time)}%` }}
              />
              <i
                className="lc-dot"
                style={{ left: `${x(shown.time)}%`, top: `${y(shown.value)}%` }}
              />
              <span
                className="lc-tip"
                style={{
                  left: `${Math.min(Math.max(x(shown.time), 10), 90)}%`,
                }}
              >
                <strong>{show(shown.value)}</strong>
                <small>{stamp(shown.time)}</small>
              </span>
            </>
          ) : null}
        </div>
        <strong className="lc-now">{show(latest.value)}</strong>
      </div>
      <div className="ax-axis lc-axis">
        <span>{stamp(now - span)}</span>
        <span>{stamp(now - span / 2)}</span>
        <span>Now</span>
      </div>
    </figure>
  );
}

function nearest(points: readonly LinePoint[], time: number) {
  let best = points[0] as LinePoint;
  for (const point of points)
    if (Math.abs(point.time - time) < Math.abs(best.time - time)) best = point;
  return best;
}
