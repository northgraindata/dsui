/*
 * Every way Shaper can show a result: value with a comparison, trend, gauge,
 * line with reference lines, bars, scatter, box plot, donut and table.
 */
import type { ReactNode } from "react";
import { useTip } from "../shared/tip";

export const palette = ["#4d8dff", "#5fd0d6", "#a87ff0", "#f0b35d", "#f07ab8"];
export const colorAt = (index: number) =>
  palette[index % palette.length] as string;

export const money = (value: number) => Math.round(value).toLocaleString("en");
const short = (value: number) =>
  value >= 1000
    ? `${Math.round(value / 100) / 10}k`
    : String(Math.round(value));

export function Widget({
  title,
  subtitle,
  size = "quarter",
  children,
}: {
  title: string;
  subtitle?: string;
  size?: "quarter" | "half" | "full";
  children: ReactNode;
}) {
  return (
    <section className="sx-widget" data-size={size} aria-label={title}>
      <header>
        <h3>{title}</h3>
        {subtitle ? <p>{subtitle}</p> : null}
      </header>
      {children}
    </section>
  );
}

export const Nothing = () => (
  <p className="sx-nothing">No rows match these filters.</p>
);

export function Value({ value, compare }: { value: number; compare?: number }) {
  const change = compare ? (value - compare) / compare : undefined;
  return (
    <div className="sx-value">
      <strong>{money(value)}</strong>
      {change === undefined ? null : (
        <span data-down={change < 0}>
          {change < 0 ? "▼" : "▲"} {Math.abs(change * 100).toFixed(1)}%
          <small>from {money(compare as number)}</small>
        </span>
      )}
    </div>
  );
}

const path = (points: [number, number][]) =>
  points
    .map(
      ([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`,
    )
    .join(" ");

export function Trend({ values }: { values: number[] }) {
  if (values.length < 2) return <Nothing />;
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const points = values.map((value, index): [number, number] => [
    (index / (values.length - 1)) * 240,
    52 - ((value - low) / span) * 46,
  ]);
  return (
    <div className="sx-value">
      <strong>{money(values.at(-1) ?? 0)}</strong>
      <svg viewBox="0 0 240 56" preserveAspectRatio="none" className="sx-spark">
        <title>{`${values.length} days, newest ${money(values.at(-1) ?? 0)}`}</title>
        <path className="sx-area" d={`${path(points)} L240 56 L0 56 Z`} />
        <path className="sx-line" d={path(points)} />
      </svg>
    </div>
  );
}

export function Gauge({
  value,
  ranges,
}: {
  /** A share from 0 to 1. */
  value: number;
  ranges: { from: number; to: number; label: string }[];
}) {
  const point = (share: number, radius: number) => {
    const angle = Math.PI * (1 - Math.min(1, Math.max(0, share)));
    return `${100 + radius * Math.cos(angle)} ${100 - radius * Math.sin(angle)}`;
  };
  const arc = (from: number, to: number) =>
    `M${point(from, 80)} A80 80 0 0 1 ${point(to, 80)}`;
  const current = ranges.find((range) => value <= range.to) ?? ranges.at(-1);
  return (
    <div className="sx-gauge">
      <svg viewBox="0 0 200 112">
        <title>{`${Math.round(value * 100)}%, ${current?.label}`}</title>
        {ranges.map((range, index) => (
          <path
            key={range.label}
            d={arc(range.from + 0.005, range.to - 0.005)}
            stroke={colorAt(index)}
            opacity={range === current ? 1 : 0.28}
          />
        ))}
        <circle
          cx={point(value, 80).split(" ")[0]}
          cy={point(value, 80).split(" ")[1]}
          r="7"
        />
      </svg>
      <strong>{Math.round(value * 100)}%</strong>
      <small>{current?.label}</small>
    </div>
  );
}

export function Legend({ names }: { names: string[] }) {
  return (
    <ul className="sx-legend">
      {names.map((name, index) => (
        <li key={name}>
          <i style={{ background: colorAt(index) }} />
          {name}
        </li>
      ))}
    </ul>
  );
}

const nice = (value: number) => {
  const step = 10 ** Math.floor(Math.log10(value || 1));
  return Math.ceil(value / step) * step;
};

function Axis({ max }: { max: number }) {
  return (
    <div className="sx-axis" aria-hidden="true">
      {[max, max / 2, 0].map((value) => (
        <span key={value}>{short(value)}</span>
      ))}
    </div>
  );
}

export interface Line {
  name: string;
  values: number[];
}

/** A line chart, or dots only when `dots` is set. */
export function Lines({
  x,
  series,
  mark,
  dots = false,
}: {
  x: string[];
  series: Line[];
  mark?: { value: number; label: string };
  dots?: boolean;
}) {
  const tip = useTip();
  if (!x.length) return <Nothing />;
  const max = nice(
    Math.max(mark?.value ?? 0, ...series.flatMap((line) => line.values)),
  );
  const atX = (index: number) => (index / Math.max(1, x.length - 1)) * 600;
  const atY = (value: number) => 150 - (value / max) * 146;
  return (
    <div className="sx-chart">
      <Axis max={max} />
      <div className="sx-plot">
        {/* biome-ignore lint/a11y/noStaticElementInteractions: hover only */}
        <svg
          viewBox="0 0 600 150"
          preserveAspectRatio="none"
          onMouseLeave={tip.hide}
        >
          <title>{`${series.map((line) => line.name).join(", ")} from ${x[0]} to ${x.at(-1)}`}</title>
          {[4, 77, 150].map((y) => (
            <line
              key={y}
              className="sx-gridline"
              x1="0"
              x2="600"
              y1={y}
              y2={y}
            />
          ))}
          {series.map((line, index) =>
            dots ? (
              <g key={line.name} fill={colorAt(index)}>
                {line.values.map((value, at) => (
                  <path
                    // biome-ignore lint/suspicious/noArrayIndexKey: one dot per x
                    key={at}
                    className="sx-dot"
                    stroke={colorAt(index)}
                    d={`M${atX(at)} ${atY(value)}h0`}
                  />
                ))}
              </g>
            ) : (
              <path
                key={line.name}
                className="sx-line"
                stroke={colorAt(index)}
                d={path(line.values.map((value, at) => [atX(at), atY(value)]))}
              />
            ),
          )}
          {mark ? (
            <line
              className="sx-markline"
              x1="0"
              x2="600"
              y1={atY(mark.value)}
              y2={atY(mark.value)}
            />
          ) : null}
          {x.map((label, at) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: hover only
            <rect
              key={label}
              x={atX(at) - 300 / x.length}
              width={600 / x.length}
              y="0"
              height="150"
              className="sx-hit"
              onMouseEnter={(event) =>
                tip.show(
                  event,
                  <>
                    <strong>{label}</strong>
                    {series.map((line) => (
                      <span key={line.name}>
                        {line.name}: {money(line.values[at] ?? 0)}
                      </span>
                    ))}
                  </>,
                )
              }
            />
          ))}
        </svg>
        {mark ? (
          <span
            className="sx-marklabel"
            style={{ top: `${(atY(mark.value) / 150) * 100}%` }}
          >
            {mark.label} {short(mark.value)}
          </span>
        ) : null}
        <div className="sx-xaxis">
          <span>{x[0]}</span>
          <span>{x[Math.floor(x.length / 2)]}</span>
          <span>{x.at(-1)}</span>
        </div>
      </div>
      {tip.node}
    </div>
  );
}

export function Bars({
  groups,
  names,
}: {
  groups: { label: string; values: number[] }[];
  names: string[];
}) {
  const tip = useTip();
  if (!groups.length) return <Nothing />;
  const max = Math.max(
    ...groups.map((group) => group.values.reduce((a, b) => a + b, 0)),
    1,
  );
  return (
    <div className="sx-bars">
      {groups.map((group) => (
        <div key={group.label}>
          <span>{group.label}</span>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: hover only */}
          <span className="sx-bar" onMouseLeave={tip.hide}>
            {group.values.map((value, index) => (
              // biome-ignore lint/a11y/noStaticElementInteractions: hover only
              <i
                key={names[index]}
                style={{
                  width: `${(value / max) * 100}%`,
                  background: colorAt(index),
                }}
                onMouseEnter={(event) =>
                  tip.show(event, `${names[index]}: ${money(value)}`)
                }
              />
            ))}
          </span>
          <b>{short(group.values.reduce((a, b) => a + b, 0))}</b>
        </div>
      ))}
      {tip.node}
    </div>
  );
}

export function BoxPlot({
  boxes,
}: {
  boxes: {
    label: string;
    min: number;
    q1: number;
    q2: number;
    q3: number;
    max: number;
  }[];
}) {
  const tip = useTip();
  if (!boxes.length) return <Nothing />;
  const max = nice(Math.max(...boxes.map((box) => box.max)));
  const at = (value: number) => `${(value / max) * 100}%`;
  return (
    <div className="sx-boxes">
      {boxes.map((box) => (
        <div key={box.label}>
          <span>{box.label}</span>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: hover only */}
          <span
            className="sx-box"
            role="img"
            aria-label={`${box.label}: median ${money(box.q2)}, from ${money(box.min)} to ${money(box.max)}`}
            onMouseEnter={(event) =>
              tip.show(
                event,
                <>
                  <strong>{box.label}</strong>
                  <span>Median {money(box.q2)}</span>
                  <span>
                    Middle half {money(box.q1)} to {money(box.q3)}
                  </span>
                  <span>
                    All {money(box.min)} to {money(box.max)}
                  </span>
                </>,
              )
            }
            onMouseLeave={tip.hide}
          >
            <i style={{ left: at(box.min), width: at(box.max - box.min) }} />
            <b style={{ left: at(box.q1), width: at(box.q3 - box.q1) }} />
            <em style={{ left: at(box.q2) }} />
          </span>
          <b>{money(box.q2)}</b>
        </div>
      ))}
      {tip.node}
    </div>
  );
}

export function Donut({ slices }: { slices: [string, number][] }) {
  const total = slices.reduce((sum, [, value]) => sum + value, 0);
  if (!total) return <Nothing />;
  let before = 0;
  return (
    <div className="sx-donut">
      <svg viewBox="0 0 42 42">
        <title>
          {slices
            .map(
              ([name, value]) =>
                `${name} ${Math.round((value / total) * 100)}%`,
            )
            .join(", ")}
        </title>
        {slices.map(([name, value], index) => {
          const share = (value / total) * 100;
          const offset = 25 - before;
          before += share;
          return (
            <circle
              key={name}
              cx="21"
              cy="21"
              r="15.9155"
              stroke={colorAt(index)}
              strokeDasharray={`${Math.max(0, share - 0.6)} ${100 - share + 0.6}`}
              strokeDashoffset={offset}
            />
          );
        })}
      </svg>
      <ul>
        {slices.map(([name, value], index) => (
          <li key={name}>
            <i style={{ background: colorAt(index) }} />
            <span>{name}</span>
            <b>{Math.round((value / total) * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
