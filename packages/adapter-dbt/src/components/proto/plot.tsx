/* One number over the latest runs, as bars that open their run. */
import { Panel } from "@northgraindata/dsui-adapter-sdk/components/ui/panel";
import { Segments } from "@northgraindata/dsui-adapter-sdk/components/ui/segments";
import { useState } from "react";
import { stamp, stampSeconds } from "./time";
import { useTip } from "./ui";

export interface Series {
  id: string;
  label: string;
  show: (value: number) => string;
}

export interface Point {
  id: string;
  at: string;
  /** One value for each series, by its id. */
  values: Record<string, number>;
  to: string;
  note: string;
}

export function Plot({
  title,
  points,
  series,
  go,
}: {
  title: string;
  /** Oldest first. */
  points: readonly Point[];
  series: readonly [Series, ...Series[]];
  go: (path: string) => void;
}) {
  const [chosen, setChosen] = useState(series[0].id);
  const tip = useTip();
  const current = series.find((item) => item.id === chosen) ?? series[0];
  const read = (point: Point) => point.values[current.id] ?? 0;
  const most = Math.max(...points.map(read)) || 1;
  const first = points[0];
  const last = points.at(-1);
  return (
    <Panel
      title={title}
      aside={
        series.length > 1 ? (
          <Segments
            label="Value"
            value={chosen}
            onChange={setChosen}
            options={series.map((item) => ({
              value: item.id,
              label: item.label,
            }))}
          />
        ) : null
      }
    >
      <div className="ax-plot">
        <div className="ax-plot-scale" aria-hidden="true">
          <small>{current.show(most)}</small>
          <small>{current.show(most / 2)}</small>
          <small>0</small>
        </div>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: only hides the tooltip */}
        <div className="ax-plot-bars" onMouseLeave={tip.hide}>
          {points.map((point) => (
            <button
              type="button"
              key={point.id}
              aria-label={`${stampSeconds(point.at)}: ${current.show(read(point))}`}
              onClick={() => go(point.to)}
              onMouseEnter={(event) =>
                tip.show(
                  event,
                  <>
                    <strong>{current.show(read(point))}</strong>
                    <span>{stampSeconds(point.at)}</span>
                    <span>{point.note}</span>
                  </>,
                )
              }
            >
              <i
                style={{
                  height: `${Math.max(2, (read(point) / most) * 100)}%`,
                }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="ax-axis ax-plot-axis">
        <span>{first ? stamp(first.at) : ""}</span>
        <span>{last ? stamp(last.at) : ""}</span>
      </div>
      {tip.node}
    </Panel>
  );
}
