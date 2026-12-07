/* One framed block with a title, for everything that sits in a box. */
import type { ReactNode } from "react";

export function Panel({
  title,
  aside,
  flush = false,
  children,
}: {
  title?: ReactNode;
  /** A link, a button or a switch at the end of the title's line. */
  aside?: ReactNode;
  /** Content that draws to the frame's edge, such as a list of rows. */
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="dsui-panel">
      {title ? (
        <header>
          <h2>{title}</h2>
          {aside}
        </header>
      ) : null}
      <div className={flush ? undefined : "dsui-panel-body"}>{children}</div>
    </section>
  );
}
