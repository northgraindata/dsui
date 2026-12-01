/* The small parts the prototype's pages are made of. */
import { Button, Tooltip } from "@northgraindata/dsui-ui";
import { type MouseEvent, type ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { Glyph, type GlyphName } from "../docs/marks";

export function IconButton({
  icon,
  label,
  onClick,
}: {
  icon: GlyphName;
  label: string;
  onClick?: () => void;
}) {
  return (
    <Tooltip label={label}>
      <Button
        variant="ghost"
        size="icon"
        aria-label={label}
        onClick={(event) => {
          event.stopPropagation();
          onClick?.();
        }}
      >
        <Glyph name={icon} />
      </Button>
    </Tooltip>
  );
}

/**
 * One tooltip for dense marks. A page can hold hundreds, too many to give each
 * its own tooltip component.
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
    node: tip
      ? createPortal(
          <div
            className="ax-tip"
            role="tooltip"
            // Kept inside the window near either edge.
            style={{
              left: Math.min(Math.max(tip.x, 118), innerWidth - 118),
              top: tip.y - 8,
            }}
          >
            {tip.content}
          </div>,
          document.body,
        )
      : null,
  };
}
