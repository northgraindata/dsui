/*
 * What an overview opens with, for extension screens: what is failing now or a
 * calm card, a row of figures, and a short history of marks.
 */

import { Button } from "@northgraindata/dsui-ui";
import type {
  CalmProps,
  FailuresProps,
  StatsProps,
  StripProps,
} from "@northgraindata/dsui-ui/kit";
import { type ReactNode, useState } from "react";
import { WorkbenchIcon } from "./icons";

export function Calm({ title, text, action }: CalmProps) {
  return (
    <section className="dsui-calm">
      <span aria-hidden="true">
        <WorkbenchIcon name="check" size={22} />
      </span>
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      {action ? (
        <Button variant="secondary" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
    </section>
  );
}

/** Failures are tall, so only a few fit before the rest of the page. */
const SHOWN = 3;

export function Failures({ title, items }: FailuresProps) {
  const [open, setOpen] = useState("");
  const [every, setEvery] = useState(false);
  return (
    <section className="dsui-failures" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <b>{items.length.toLocaleString("en-US")}</b>
        <span className="dsui-toolbar-grow" />
        {items.length > SHOWN ? (
          <button
            type="button"
            className="dsui-summary-link"
            onClick={() => setEvery(!every)}
          >
            {every ? "Show fewer" : "Show all"}
          </button>
        ) : null}
      </header>
      {(every ? items : items.slice(0, SHOWN)).map((item) => (
        <article key={item.id}>
          <div className="dsui-failure-line">
            <button
              type="button"
              className="dsui-failure-main"
              aria-expanded={open === item.id}
              onClick={() => setOpen(open === item.id ? "" : item.id)}
            >
              <span className="dsui-failure-chevron" aria-hidden="true">
                {open === item.id ? "⌄" : "›"}
              </span>
              <span>
                <span className="dsui-failure-title">
                  <strong>{item.title}</strong>
                </span>
                <code>{item.cause}</code>
                <small>{item.detail}</small>
              </span>
            </button>
            {item.strip ?? <span />}
            <span className="dsui-record-actions">{item.actions}</span>
          </div>
          {open === item.id ? (
            <pre className="dsui-failure-log">
              {(item.log?.length ? item.log : [item.cause]).map(
                (line, index) => (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: a log only grows
                    key={index}
                    data-error={line === item.cause || /^FAIL /.test(line)}
                  >
                    {line}
                  </span>
                ),
              )}
            </pre>
          ) : null}
        </article>
      ))}
    </section>
  );
}

export function Stats({ items }: StatsProps) {
  return (
    <dl className="dsui-stat-tiles">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          {item.note ? (
            <p className="dsui-stat-tile-detail">{item.note}</p>
          ) : null}
          {item.share === undefined ? null : (
            <span className="dsui-stat-tile-bar" aria-hidden="true">
              <i
                data-tone={item.share > 0.85 ? "warning" : "running"}
                style={{ width: `${Math.min(1, item.share) * 100}%` }}
              />
            </span>
          )}
        </div>
      ))}
    </dl>
  );
}

export function Strip({ marks, summary, fill = false }: StripProps) {
  const [shown, setShown] = useState<{
    content: ReactNode;
    x: number;
    y: number;
  }>();
  return (
    // One element, not a button for each mark: a long list stays usable by keyboard.
    // biome-ignore lint/a11y/noStaticElementInteractions: hover only; the label says the rest
    <span
      className="dsui-run-history"
      data-fill={fill || undefined}
      role="img"
      aria-label={summary}
      onMouseLeave={() => setShown(undefined)}
    >
      {marks.map((mark) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: hover only
        <i
          key={mark.id}
          data-tone={mark.tone}
          onMouseEnter={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            setShown({
              content: mark.tip,
              x: box.left + box.width / 2,
              y: box.top,
            });
          }}
        />
      ))}
      {shown ? (
        <span
          className="dsui-run-tip"
          style={{ left: shown.x, top: shown.y }}
          aria-hidden="true"
        >
          {shown.content}
        </span>
      ) : null}
    </span>
  );
}
