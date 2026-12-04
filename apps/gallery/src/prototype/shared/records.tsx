/* The small pieces record lists and record pages are made of. */
import { notify } from "@northgraindata/dsui-ui";
import type { ReactNode } from "react";
import "./records.css";

export function Pill({ tone, label }: { tone: string; label: string }) {
  return (
    <span className="ax-pill" data-state={tone}>
      <i className="ax-dot" data-state={tone} aria-hidden="true" />
      {label}
    </span>
  );
}

export function Dot({ tone, label }: { tone: string; label: string }) {
  return (
    <i
      className="ax-dot"
      data-state={tone}
      role="img"
      aria-label={label}
      title={label}
    />
  );
}

/** A share of a whole, drawn. The text beside it says the numbers. */
export function Bar({
  share,
  tone = "accent",
  label,
}: {
  share: number;
  tone?: "accent" | "warn" | "bad" | "good";
  label: string;
}) {
  return (
    <span className="rx-bar" data-tone={tone} role="img" aria-label={label}>
      <i
        style={{
          width: `${Math.min(100, Math.max(share > 0 ? 1.5 : 0, share * 100))}%`,
        }}
      />
    </span>
  );
}

export function Tiles({
  items,
}: {
  items: { label: string; value: ReactNode; note?: ReactNode }[];
}) {
  return (
    <dl className="rx-tiles">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          {item.note ? <small>{item.note}</small> : null}
        </div>
      ))}
    </dl>
  );
}

/** Says it copied only once the clipboard has taken the text. */
export const copy = (text: string, what: string) => {
  const done = navigator.clipboard?.writeText(text) ?? Promise.reject();
  done.then(
    () => notify.success(`${what} copied`),
    () =>
      notify.error(`Could not copy the ${what.toLowerCase()}`, {
        description: "The browser did not allow access to the clipboard.",
      }),
  );
};

export const oneLine = (sql: string) => sql.replace(/\s+/g, " ");
