import type { CSSProperties, ReactElement } from "react";

/** Width of a card; it is drawn at twice this for sharp text on retina screens. */
export const CARD_WIDTH = 1200;
export const PAD = 52;
export const INNER = CARD_WIDTH - PAD * 2;

export const C = {
  bg: "#040813",
  surface: "#080e1b",
  raised: "#0c1323",
  border: "#172134",
  strong: "#273651",
  primary: "#f0f3fc",
  secondary: "#b0c1df",
  subtle: "#93a9ca",
  faint: "#6c83a7",
  accent: "#2870ff",
  accentDeep: "#1d4fd8",
  link: "#74abff",
  previous: "#2a3a58",
  good: "#0fe39a",
  goodBg: "#05342f",
  warn: "#edbd54",
  warnBg: "#33280f",
  bad: "#ff547f",
  badBg: "#3a0f1e",
  badLine: "#5a1a2e",
};

export const svgUri = (svg: string) =>
  `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
export type Node = ReactElement | string | null | undefined | false;
type Props = {
  style?: CSSProperties;
  src?: string;
  width?: number;
  height?: number;
};

/** Satori lays out only flex boxes, so every div is one. */
export function h(
  style: CSSProperties,
  ...children: (Node | Node[])[]
): ReactElement {
  const kids = children
    .flat()
    .filter((item) => item !== null && item !== undefined && item !== false);
  return {
    type: "div",
    key: null,
    props: { style: { display: "flex", ...style }, children: kids },
  };
}
export const text = (style: CSSProperties, value: string | number) =>
  h(style, String(value));
export function img(
  src: string,
  width: number,
  height = width,
  style: CSSProperties = {},
): ReactElement<Props> {
  return {
    type: "img",
    key: null,
    props: {
      src,
      width,
      height,
      style: { width, height, objectFit: "contain", ...style },
    },
  };
}

type Unit = "number" | "money" | "percent";
export function formatter(unit: Unit, currency: string, compact = false) {
  const options: Record<Unit, Intl.NumberFormatOptions> = {
    money: {
      style: "currency",
      currency,
      maximumFractionDigits: compact ? 1 : 0,
    },
    percent: { maximumFractionDigits: 1 },
    number: { maximumFractionDigits: compact ? 1 : 2 },
  };
  const format = new Intl.NumberFormat("en-US", {
    ...options[unit],
    ...(compact && { notation: "compact" }),
  });
  return (value: number) =>
    `${format.format(value)}${unit === "percent" ? "%" : ""}`;
}

/** The change from previous to value, in percent; undefined when it cannot be said. */
export function change(value: number, previous: number | undefined) {
  if (previous === undefined || previous === 0) return;
  return ((value - previous) / Math.abs(previous)) * 100;
}

/** A change, green when it went the good way. */
export function delta(percent: number, higherIsBetter = true, size = 18) {
  const flat = Math.abs(percent) < 0.05;
  const good = percent > 0 === higherIsBetter;
  let [color, background] = good ? [C.good, C.goodBg] : [C.bad, C.badBg];
  if (flat) [color, background] = [C.subtle, C.raised];
  let sign = percent > 0 ? "+" : "−";
  if (flat) sign = "";
  return h(
    {
      padding: `${size / 4}px ${size / 2}px`,
      borderRadius: 999,
      background,
      color,
      fontSize: size,
      fontWeight: 600,
    },
    `${sign}${Math.abs(percent).toFixed(1)}%`,
  );
}

type Label = {
  x: number;
  y: number;
  text: string;
  size?: number;
  mono?: boolean;
  end?: boolean;
  color?: string;
};
export function plot(
  svg: string,
  width: number,
  height: number,
  labels: Label[],
) {
  return h(
    { position: "relative", width, height },
    img(svgUri(svg), width, height, { position: "absolute", left: 0, top: 0 }),
    labels.map((label) =>
      text(
        {
          position: "absolute",
          left: label.end ? label.x - 140 : label.x - 70,
          top: label.y - 11,
          width: 140,
          height: 22,
          alignItems: "center",
          justifyContent: label.end ? "flex-end" : "center",
          fontSize: label.size ?? 14,
          fontFamily: label.mono ? "Mono" : "Inter",
          color: label.color ?? C.faint,
        },
        label.text,
      ),
    ),
  );
}

export function axisLabels(labels: readonly string[]) {
  const step = Math.max(1, Math.ceil(labels.length / 7));
  return labels.map((label, index) => (index % step === 0 ? label : ""));
}
