/* A short history: one mark each, oldest first, explained on hover. */
import type { ReactNode } from "react";
import { useTip } from "./tip";

export interface Mark {
  id: string | number;
  tone: string;
  tip: ReactNode;
}

export function Strip({
  marks,
  summary,
  className = "",
  empty = "",
}: {
  marks: readonly Mark[];
  /** Said by screen readers instead of the marks. */
  summary: string;
  className?: string;
  empty?: string;
}) {
  const tip = useTip();
  return (
    // One element, not a button each: a long list stays usable by keyboard.
    // biome-ignore lint/a11y/noStaticElementInteractions: hover only; the label says the rest
    <span
      className={`ax-strip ${className}`}
      role="img"
      aria-label={summary}
      onMouseLeave={tip.hide}
    >
      {marks.map((mark) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: hover only
        <i
          key={mark.id}
          data-state={mark.tone}
          onMouseEnter={(event) => tip.show(event, mark.tip)}
        />
      ))}
      {marks.length || !empty ? null : <small>{empty}</small>}
      {tip.node}
    </span>
  );
}
