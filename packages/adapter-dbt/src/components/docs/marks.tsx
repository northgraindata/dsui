/* The documentation's icons: one glyph per meaning, drawn on a 24 grid. */
import type { CSSProperties } from "react";
import type { DocResource } from "../../docs/model";
import { TYPE_LABELS } from "../../docs/shared";
import { brandLogos } from "./brands.generated";

const glyphs = {
  folder:
    "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  link: "M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500",
  history: "M4 12a8 8 0 1 0 2.5-5.800M4 4v4h4M12 8v4l3 2",
  copy: "M9 9h10v11H9zM5 15V4h10",
  play: "M8 5.5v13l10-6.5z",
  plus: "M12 5v14M5 12h14",
  expand: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7",
  stop: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5h5v5h-5z",
  retry: "M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4",
  down: "m7 10 5 5 5-5",
  left: "m14 6-6 6 6 6",
  right: "m10 6 6 6-6 6",
  plug: "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4",
  bolt: "M13 3 5 14h6l-1 7 8-11h-6z",
  close: "M6 6l12 12M18 6 6 18",
  arrow: "M5 12h14M13 6l6 6-6 6",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  alert: "M12 4 3 20h18zM12 10v4M12 17h.01",
  check: "m5 12 5 5L19 7",
  external: "M14 5h5v5M19 5l-8 8M18 14v5H5V6h5",
  download: "M12 4v12M7 11l5 5 5-5M4 20h16",
  code: "m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14",
  sql: "M5 6c0-1.1 3.1-2 7-2s7 .9 7 2-3.1 2-7 2-7-.9-7-2zM5 6v12c0 1.1 3.1 2 7 2s7-.9 7-2V6M5 12c0 1.1 3.1 2 7 2s7-.9 7-2",
} as const;

export type GlyphName = keyof typeof glyphs;

export function Glyph({ name, size = 15 }: { name: GlyphName; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={glyphs[name]} />
    </svg>
  );
}

const names: Record<string, string> = {
  hubspot: "HubSpot",
  postgres: "PostgreSQL",
};
export const brandLabel = (brand: string) =>
  names[brand] ?? brand.charAt(0).toUpperCase() + brand.slice(1);

/** A service's own logo, or nothing when DSUI has none for it. */
export function BrandMark({
  brand,
  size = 16,
}: {
  brand: string;
  size?: number;
}) {
  const logo = brandLogos[brand];
  return logo ? (
    <img
      className="db-logo"
      src={logo}
      alt={brandLabel(brand)}
      title={brandLabel(brand)}
      width={size}
      height={size}
    />
  ) : null;
}

const types: Record<DocResource["type"], [color: string, glyph: GlyphName]> = {
  source: ["#4fc18c", "plug"],
  seed: ["#c9a45c", "folder"],
  model: ["#4d8dff", "sql"],
  snapshot: ["#a87ff0", "history"],
  exposure: ["#f08a5d", "external"],
  semantic_model: ["#5fd0d6", "folder"],
  metric: ["#f07ab8", "bolt"],
};

/**
 * A resource's type, with the logo of the service behind it in the corner: the
 * type stays the first thing read.
 */
export function TypeMark({
  type,
  size = 16,
  brand,
}: {
  type: DocResource["type"];
  size?: number;
  brand?: string;
}) {
  const [color, glyph] = types[type];
  const label = TYPE_LABELS[type][0];
  const name = brand ? `${label}, ${brandLabel(brand)}` : label;
  return (
    <span
      className="db-mark"
      style={{ "--type": color, width: size, height: size } as CSSProperties}
      role="img"
      aria-label={name}
      title={name}
    >
      <Glyph name={glyph} size={size - 4} />
      {brand ? (
        <span className="db-brand" aria-hidden="true">
          <BrandMark
            brand={brand}
            size={Math.max(9, Math.round(size * 0.46))}
          />
        </span>
      ) : null}
    </span>
  );
}
