import type { ReactElement } from "react";
import {
  axisLabels,
  C,
  change,
  delta,
  formatter,
  h,
  INNER,
  img,
  plot,
  svgUri,
  text,
} from "./draw";
import type { ChartCard, KpiCard, QualityCard } from "./schema";

function legend(card: ChartCard) {
  const [now, before] = card.series;
  if (!(now && before)) return null;
  const item = (color: string, label: string) =>
    h(
      { alignItems: "center", gap: 8 },
      h({ width: 14, height: 14, borderRadius: 4, background: color }),
      text({ fontSize: 17, color: C.subtle }, label),
    );
  return h(
    { gap: 24, marginBottom: 22 },
    item(C.accent, now.name),
    item(C.previous, before.name),
  );
}

function bars(card: ChartCard) {
  const [now, before] = card.series;
  const values = now?.values ?? [];
  const top = Math.max(...values, 0) || 1;
  const format = formatter(card.unit, card.currency);
  const showChange = Boolean(before);
  const valueWidth = 150;
  const changeWidth = showChange ? 116 : 0;
  const labelWidth = 220;
  const barWidth =
    INNER - labelWidth - valueWidth - changeWidth - 20 * (showChange ? 3 : 2);
  return h(
    { flexDirection: "column", gap: 16 },
    card.labels.map((label, index) => {
      const value = values[index] ?? 0;
      const percent = change(value, before?.values[index]);
      const highlighted =
        card.highlight === undefined || card.highlight === index;
      return h(
        { alignItems: "center", gap: 20 },
        text(
          {
            width: labelWidth,
            fontSize: 21,
            color: C.secondary,
            overflow: "hidden",
          },
          label,
        ),
        h(
          {
            width: barWidth,
            height: 38,
            background: C.surface,
            borderRadius: 8,
          },
          h({
            width: Math.max((Math.max(value, 0) / top) * barWidth, 4),
            height: 38,
            borderRadius: 8,
            background: highlighted
              ? `linear-gradient(90deg, ${C.accentDeep}, ${C.accent})`
              : C.strong,
          }),
        ),
        text(
          {
            width: valueWidth,
            justifyContent: "flex-end",
            fontSize: 22,
            fontWeight: 600,
          },
          format(value),
        ),
        showChange &&
          h(
            { width: changeWidth, justifyContent: "flex-end" },
            percent === undefined ? null : delta(percent, true, 16),
          ),
      );
    }),
  );
}

function columns(card: ChartCard) {
  const [now, before] = card.series;
  const values = now?.values ?? [];
  const top = Math.max(...values, ...(before?.values ?? []), 0) || 1;
  const full = formatter(card.unit, card.currency);
  const compact = formatter(card.unit, card.currency, true);
  // Exact values while they fit above a column.
  const format = (value: number) =>
    full(value).length <= 8 ? full(value) : compact(value);
  const slot = INNER / card.labels.length;
  const plotHeight = 300;
  const barHeight = (value: number) =>
    Math.max((Math.max(value, 0) / top) * (plotHeight - 36), 2);
  const wide = Math.min(56, slot * 0.36);
  return h(
    { flexDirection: "column" },
    legend(card),
    h(
      {
        alignItems: "flex-end",
        height: plotHeight,
        borderBottom: `1px solid ${C.strong}`,
      },
      card.labels.map((_, index) => {
        const highlighted = card.highlight === index;
        return h(
          {
            width: slot,
            flexDirection: "column",
            alignItems: "center",
            gap: 8,
          },
          text(
            {
              fontSize: 15,
              fontFamily: "Mono",
              color: highlighted ? C.warn : C.secondary,
            },
            format(values[index] ?? 0),
          ),
          h(
            { alignItems: "flex-end", gap: 6 },
            before &&
              h({
                width: wide * 0.72,
                height: barHeight(before.values[index] ?? 0),
                borderRadius: "6px 6px 0 0",
                background: C.previous,
              }),
            h({
              width: before ? wide : wide * 1.4,
              height: barHeight(values[index] ?? 0),
              borderRadius: "6px 6px 0 0",
              background: highlighted ? C.warn : C.accent,
            }),
          ),
        );
      }),
    ),
    h(
      { marginTop: 14 },
      card.labels.map((label, index) =>
        text(
          {
            width: slot,
            justifyContent: "center",
            fontSize: 16,
            color: card.highlight === index ? C.warn : C.faint,
          },
          label,
        ),
      ),
    ),
  );
}

/** Up to about seven labels along an axis, evenly spaced. */
function line(card: ChartCard) {
  const [now, before] = card.series;
  const values = now?.values ?? [];
  const all = [...values, ...(before?.values ?? [])];
  const span =
    Math.max(...all) - Math.min(...all) || Math.abs(all[0] ?? 1) || 1;
  const lo = Math.min(...all) - span * 0.15;
  const hi = Math.max(...all) + span * 0.1;
  const width = INNER;
  const height = 320;
  const left = 76;
  const bottom = 36;
  const plotBottom = height - bottom;
  const x = (index: number) =>
    left +
    (values.length === 1 ? 0.5 : index / (values.length - 1)) *
      (width - left - 12);
  const y = (value: number) =>
    12 + (1 - (value - lo) / (hi - lo)) * (plotBottom - 24);
  const path = (list: readonly number[]) =>
    list
      .map(
        (value, index) =>
          `${index ? "L" : "M"}${x(index).toFixed(1)},${y(value).toFixed(1)}`,
      )
      .join(" ");
  const ticks = [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1];
  const format = formatter(card.unit, card.currency, true);
  const last = values.length - 1;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.accent}" stop-opacity="0.32"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map((tick) => `<line x1="${left}" x2="${width}" y1="${y(tick)}" y2="${y(tick)}" stroke="${C.border}"/>`).join("")}
    <path d="${path(values)} L${x(last)},${plotBottom} L${x(0)},${plotBottom} Z" fill="url(#a)"/>
    ${before ? `<path d="${path(before.values)}" fill="none" stroke="${C.faint}" stroke-width="2.5" stroke-dasharray="7 7"/>` : ""}
    <path d="${path(values)}" fill="none" stroke="${C.link}" stroke-width="3.5" stroke-linejoin="round"/>
    ${card.highlight !== undefined ? `<circle cx="${x(card.highlight)}" cy="${y(values[card.highlight] ?? 0)}" r="9" fill="${C.bg}" stroke="${C.warn}" stroke-width="3.5"/>` : ""}
  </svg>`;
  return h(
    { flexDirection: "column" },
    legend(card),
    plot(svg, width, height, [
      ...ticks.map((tick) => ({
        x: left - 14,
        y: y(tick),
        text: format(tick),
        mono: true,
        end: true,
      })),
      ...axisLabels(card.labels).flatMap((label, index) =>
        label ? [{ x: x(index), y: height - 12, text: label, size: 15 }] : [],
      ),
    ]),
  );
}

function sparkline(
  values: readonly number[],
  color: string,
  width: number,
  height: number,
) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const x = (index: number) => (index / (values.length - 1)) * (width - 16) + 8;
  const y = (value: number) =>
    10 + (1 - (value - lo) / (hi - lo || 1)) * (height - 20);
  const d = values
    .map(
      (value, index) =>
        `${index ? "L" : "M"}${x(index).toFixed(1)},${y(value).toFixed(1)}`,
    )
    .join(" ");
  const end = values.length - 1;
  return img(
    svgUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0.3"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${x(end)},${height} L${x(0)},${height} Z" fill="url(#a)"/><path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round"/><circle cx="${x(end)}" cy="${y(values[end] ?? 0)}" r="6" fill="${color}"/></svg>`,
    ),
    width,
    height,
  );
}

export function kpi(card: KpiCard) {
  const [single] = card.metrics;
  if (single && card.metrics.length === 1) {
    const format = formatter(single.unit, single.currency);
    const percent = change(single.value, single.previous);
    const good = percent === undefined || percent > 0 === single.higherIsBetter;
    return h(
      { alignItems: "center", justifyContent: "space-between", gap: 40 },
      h(
        { flexDirection: "column", gap: 18 },
        text(
          { fontSize: 104, fontWeight: 600, letterSpacing: -4, lineHeight: 1 },
          format(single.value),
        ),
        percent !== undefined &&
          h(
            { alignItems: "center", gap: 14 },
            delta(percent, single.higherIsBetter, 20),
            single.previous !== undefined &&
              text(
                { fontSize: 20, color: C.subtle },
                `vs ${format(single.previous)}${single.compared ? ` ${single.compared}` : ""}`,
              ),
          ),
      ),
      single.trend &&
        h(
          { flexDirection: "column", gap: 10, alignItems: "flex-end" },
          sparkline(single.trend, good ? C.link : C.warn, 420, 120),
          single.trendLabel &&
            text(
              { fontSize: 15, color: C.faint, fontFamily: "Mono" },
              single.trendLabel,
            ),
        ),
    );
  }
  return h(
    { gap: 18 },
    card.metrics.map((metric) => {
      const percent = change(metric.value, metric.previous);
      return h(
        {
          flex: 1,
          flexDirection: "column",
          gap: 22,
          padding: 26,
          borderRadius: 16,
          background: C.surface,
          border: `1px solid ${C.border}`,
        },
        text({ fontSize: 18, color: C.subtle }, metric.label),
        text(
          {
            fontSize: card.metrics.length > 3 ? 42 : 54,
            fontWeight: 600,
            letterSpacing: -2,
          },
          formatter(metric.unit, metric.currency)(metric.value),
        ),
        h(
          { alignItems: "center", gap: 10, height: 30 },
          percent !== undefined && delta(percent, metric.higherIsBetter, 16),
          metric.compared &&
            text({ fontSize: 15, color: C.faint }, metric.compared),
        ),
      );
    }),
  );
}

/** Columns by distance from the sources, so data flows left to right. */
export function quality(card: QualityCard) {
  const { values, expected } = card;
  const all = [...values, ...expected.low, ...expected.high];
  const span = Math.max(...all) - Math.min(...all) || 1;
  const lo = Math.min(...all) - span * 0.1;
  const hi = Math.max(...all) + span * 0.08;
  const width = card.checks.length ? 700 : INNER;
  const height = 320;
  const left = 70;
  const plotBottom = height - 36;
  const x = (index: number) =>
    left + (index / (values.length - 1)) * (width - left - 14);
  const y = (value: number) =>
    12 + (1 - (value - lo) / (hi - lo)) * (plotBottom - 24);
  const upper = expected.high
    .map((value, index) => `${index ? "L" : "M"}${x(index)},${y(value)}`)
    .join(" ");
  const lower = [...expected.low.entries()]
    .reverse()
    .map(([index, value]) => `L${x(index)},${y(value)}`)
    .join(" ");
  const d = values
    .map((value, index) => `${index ? "L" : "M"}${x(index)},${y(value)}`)
    .join(" ");
  const outside = values.flatMap((value, index) =>
    value < (expected.low[index] ?? value) ||
    value > (expected.high[index] ?? value)
      ? [index]
      : [],
  );
  const ticks = [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1];
  const format = formatter("number", "USD", true);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    ${ticks.map((tick) => `<line x1="${left}" x2="${width}" y1="${y(tick)}" y2="${y(tick)}" stroke="${C.border}"/>`).join("")}
    <path d="${upper} ${lower} Z" fill="${C.accent}" fill-opacity="0.13"/>
    <path d="${d}" fill="none" stroke="${C.link}" stroke-width="3" stroke-linejoin="round"/>
    ${outside.map((index) => `<circle cx="${x(index)}" cy="${y(values[index] ?? 0)}" r="11" fill="${C.bad}" fill-opacity="0.25"/><circle cx="${x(index)}" cy="${y(values[index] ?? 0)}" r="6" fill="${C.bad}"/>`).join("")}
  </svg>`;
  const chart = plot(svg, width, height, [
    ...ticks.map((tick) => ({
      x: left - 12,
      y: y(tick),
      text: format(tick),
      mono: true,
      end: true,
    })),
    ...axisLabels(card.labels).flatMap((label, index) =>
      label ? [{ x: x(index), y: height - 12, text: label }] : [],
    ),
  ]);
  if (!card.checks.length) return chart;
  return h(
    { gap: 30, alignItems: "center" },
    chart,
    h(
      { flex: 1, flexDirection: "column", gap: 14 },
      card.checks.map((item) =>
        h(
          {
            flexDirection: "column",
            gap: 4,
            padding: "14px 18px",
            borderRadius: 12,
            background: C.surface,
            border: `1px solid ${item.failing ? C.badLine : C.border}`,
          },
          text({ fontSize: 15, color: C.faint }, item.label),
          h(
            { alignItems: "baseline", gap: 10 },
            text(
              {
                fontSize: 28,
                fontWeight: 600,
                color: item.failing ? C.bad : C.primary,
              },
              item.value,
            ),
            item.usual && text({ fontSize: 15, color: C.subtle }, item.usual),
          ),
        ),
      ),
    ),
  );
}

export function chart(card: ChartCard): ReactElement {
  if (card.chart === "bars") return bars(card);
  if (card.chart === "columns") return columns(card);
  return line(card);
}
