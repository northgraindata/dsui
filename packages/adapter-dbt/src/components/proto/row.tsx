/*
 * A table row that opens its record and still holds its own controls. A link
 * or a button cannot contain buttons, so the row takes the link's role.
 */
import type { ReactNode } from "react";

export function Row({
  open,
  label,
  children,
}: {
  open: () => void;
  /** The row's accessible name, when its text is not enough. */
  label?: string;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: the row holds controls
    <div
      className="ax-tr"
      role="link"
      tabIndex={0}
      aria-label={label}
      onClick={open}
      onKeyDown={(event) =>
        event.key === "Enter" && event.target === event.currentTarget && open()
      }
    >
      {children}
    </div>
  );
}

/** Controls inside a row, which must not open it. */
export function RowControls({
  children,
  className = "ax-row-actions",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: only stops the row from opening
    // biome-ignore lint/a11y/useKeyWithClickEvents: only stops the row from opening
    <span className={className} onClick={(event) => event.stopPropagation()}>
      {children}
    </span>
  );
}
