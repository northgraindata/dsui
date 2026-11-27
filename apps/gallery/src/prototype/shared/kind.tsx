/*
 * Technology logos: the original where we have it, otherwise the icon Dagster
 * ships (see kind-icons.generated.ts).
 */
import type { CSSProperties } from "react";
import {
  kindKey,
  kindStyle,
} from "../../../../../packages/adapter-dagster/src/components/kinds";
import { originalLogos } from "./brands";
import { Glyph } from "./glyphs";

/** The technology's own icon from Dagster's set, or a plain mark. */
export function KindMark({ kind, size = 16 }: { kind: string; size?: number }) {
  const original = originalLogos[kindKey(kind)];
  const style = original
    ? { ...kindStyle(kind), icon: original, mono: false }
    : kindStyle(kind);
  return (
    <span
      className="ax-kind-mark"
      style={
        {
          "--kind": style.color ?? "var(--color-text-faint)",
          width: size,
          height: size,
        } as CSSProperties
      }
      title={kindLabel(kind)}
      role="img"
      aria-label={kindLabel(kind)}
    >
      {style.icon ? (
        <i
          data-mono={style.mono || undefined}
          style={
            style.mono
              ? { maskImage: `url("${style.icon}")` }
              : { backgroundImage: `url("${style.icon}")` }
          }
        />
      ) : (
        <Glyph name="plug" size={size - 3} />
      )}
    </span>
  );
}

/** Names Dagster has no icon or label for, written as their owners do. */
const names: Record<string, string> = { hubspot: "HubSpot" };
export const kindLabel = (kind: string) => names[kind] ?? kindStyle(kind).label;
