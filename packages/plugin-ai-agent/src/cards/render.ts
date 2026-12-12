import { createRequire } from "node:module";
import type * as ResvgModule from "@resvg/resvg-js";
import type { ReactElement } from "react";
import satori from "satori";
import backdrop from "./assets/backdrop.b64" with { type: "text" };
import inter400 from "./assets/inter-400.b64" with { type: "text" };
import inter600 from "./assets/inter-600.b64" with { type: "text" };
import logoSvg from "./assets/logo.svg" with { type: "text" };
import mono400 from "./assets/mono-400.b64" with { type: "text" };
import { brandIn, mark } from "./brands";
import { chart, kpi, quality } from "./charts";
import { C, CARD_WIDTH, h, img, PAD, svgUri, text } from "./draw";
import { lineage } from "./lineage";
import type { Card } from "./schema";

export { change } from "./draw";
export { layers } from "./lineage";

const fonts = [
  {
    name: "Inter",
    data: Buffer.from(inter400, "base64"),
    weight: 400 as const,
  },
  {
    name: "Inter",
    data: Buffer.from(inter600, "base64"),
    weight: 600 as const,
  },
  { name: "Mono", data: Buffer.from(mono400, "base64"), weight: 400 as const },
];
const logo = svgUri(logoSvg);

function stamp(now: Date) {
  const date = now.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const time = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  return `${date}, ${time} UTC`;
}

/** Where the numbers come from: tools as their logos, tables by name. */
function sources(source: string, icon: string | undefined) {
  const parts = source.split("·").map(brandIn);
  // The service's own icon stands in only when no name in the source has a logo.
  const fallback = parts.some((part) => part.brand) ? undefined : icon;
  return h(
    {
      alignItems: "center",
      gap: 10,
      fontFamily: "Mono",
      fontSize: 15,
      color: C.subtle,
    },
    fallback && img(fallback, 22),
    parts.map(({ brand, rest }) =>
      h(
        { alignItems: "center", gap: 8 },
        brand && mark(brand, 24),
        rest && text({}, rest),
      ),
    ),
  );
}

type Frame = { card: Card; body: ReactElement; icon?: string; now: Date };

/** The frame every card shares: what it shows, the content, and where it comes from. */
function frame({ card, body, icon, now }: Frame) {
  const kind = {
    chart: "Chart",
    kpi: "KPI",
    lineage: "Lineage",
    quality: "Data quality",
  }[card.type];
  return h(
    {
      width: CARD_WIDTH,
      boxSizing: "border-box",
      flexDirection: "column",
      padding: `44px ${PAD}px 0`,
      fontFamily: "Inter",
      color: C.primary,
    },
    h(
      { flexDirection: "column", gap: 10 },
      text(
        {
          fontFamily: "Mono",
          fontSize: 15,
          letterSpacing: 2.4,
          color: C.link,
          textTransform: "uppercase",
        },
        `${kind} · ${card.topic}`,
      ),
      text(
        { fontSize: 38, fontWeight: 600, letterSpacing: -1, lineHeight: 1.15 },
        card.title,
      ),
      card.subtitle &&
        text({ fontSize: 20, color: C.subtle, lineHeight: 1.4 }, card.subtitle),
    ),
    h({ flexDirection: "column", padding: "34px 0 38px" }, body),
    h(
      {
        alignItems: "center",
        justifyContent: "space-between",
        height: 72,
        borderTop: `1px solid ${C.border}`,
      },
      h(
        { alignItems: "center", gap: 10 },
        img(logo, 26),
        text({ fontSize: 18, fontWeight: 600, letterSpacing: -0.3 }, "DSUI"),
      ),
      h(
        { alignItems: "center", gap: 18 },
        sources(card.source, icon),
        text({ fontFamily: "Mono", fontSize: 15, color: C.faint }, stamp(now)),
      ),
    ),
  );
}

/**
 * resvg ships a native binary per platform. Loaded at run time, so the bundle
 * that DSUI builds from this plugin leaves the binary in node_modules.
 */
function resvg(): typeof ResvgModule {
  const load = createRequire(import.meta.url);
  return load("@resvg/resvg-js");
}

/**
 * Lays the frame over the aurora, darkened so the text stays readable. Added to
 * the finished SVG because a card's height is known only after layout.
 */
function onBackdrop(svg: string) {
  const end = svg.indexOf(">") + 1;
  const size = `width="${CARD_WIDTH}" height="100%"`;
  return `${svg.slice(0, end)}<defs><linearGradient id="scrim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${C.bg}" stop-opacity="0.9"/><stop offset="1" stop-color="${C.bg}" stop-opacity="0.66"/></linearGradient></defs><rect ${size} fill="${C.bg}"/><image href="data:image/jpeg;base64,${backdrop}" ${size} preserveAspectRatio="xMidYMid slice"/><rect ${size} fill="url(#scrim)"/>${svg.slice(end)}`;
}

function draw(card: Card, icons: ReadonlyMap<string, string>): ReactElement {
  switch (card.type) {
    case "chart":
      return chart(card);
    case "kpi":
      return kpi(card);
    case "lineage":
      return lineage(card, icons);
    default:
      return quality(card);
  }
}

export type RenderOptions = {
  /** Icons by service id, as data URLs. */
  icons?: ReadonlyMap<string, string>;
  now?: Date;
};

/** Draws a card as a PNG, twice the card's width. */
export async function renderCard(
  card: Card,
  { icons = new Map(), now = new Date() }: RenderOptions = {},
) {
  const body = draw(card, icons);
  const icon = card.serviceId ? icons.get(card.serviceId) : undefined;
  const svg = await satori(frame({ card, body, icon, now }), {
    width: CARD_WIDTH,
    fonts,
  });
  return Buffer.from(
    new (resvg().Resvg)(onBackdrop(svg), {
      fitTo: { mode: "width", value: CARD_WIDTH * 2 },
      font: { loadSystemFonts: false },
    })
      .render()
      .asPng(),
  );
}

/** A short description of a card, for screen readers and notifications. */
export function cardAlt(card: Card) {
  return [card.title, card.subtitle, `Source: ${card.source}`]
    .filter(Boolean)
    .join(". ");
}
