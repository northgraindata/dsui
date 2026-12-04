import { type MouseEvent, type ReactNode, useState } from "react";
import { useDisplayPreferences } from "../preferences";
import { shortStamp } from "../record-format";

/** A time with seconds, in the reader's own settings. */
export function useStamp() {
  const settings = useDisplayPreferences();
  return (value: string) => shortStamp(value, settings, new Date(), true);
}

export function Dot({ state }: { state: string }) {
  return <i className="dsui-rg-dot" data-state={state} aria-hidden="true" />;
}

export function Pill({ state, label }: { state: string; label: string }) {
  return (
    <span className="dsui-rg-pill" data-state={state}>
      <Dot state={state} />
      {label}
    </span>
  );
}

export function Panel({
  title,
  aside,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="dsui-rg-panel">
      <div className="dsui-rg-panel-head">
        <h2>{title}</h2>
        {aside}
      </div>
      <div className="dsui-rg-panel-body">{children}</div>
    </section>
  );
}

/** Half the tooltip's widest, so it stays inside the window near an edge. */
const HALF = 118;

/**
 * One tooltip for dense marks: a grid holds hundreds of squares, too many to
 * give each its own tooltip component.
 */
export function useTip() {
  const [tip, setTip] = useState<{
    x: number;
    y: number;
    content: ReactNode;
  }>();
  return {
    show: (event: MouseEvent<Element>, content: ReactNode) => {
      const box = event.currentTarget.getBoundingClientRect();
      setTip({ x: box.left + box.width / 2, y: box.top, content });
    },
    hide: () => setTip(undefined),
    node: tip ? (
      <div
        className="dsui-rg-tip"
        role="tooltip"
        style={{
          left: Math.min(Math.max(tip.x, HALF), window.innerWidth - HALF),
          top: tip.y - 8,
        }}
      >
        {tip.content}
      </div>
    ) : null,
  };
}
