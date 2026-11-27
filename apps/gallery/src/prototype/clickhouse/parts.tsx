import { Button, Modal, notify, Tooltip } from "@northgraindata/dsui-ui";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Art, type ArtName } from "../shared/art";
import { Glyph, type GlyphName } from "../shared/glyphs";
import { Row } from "../shared/row";
import { stampSeconds } from "../shared/time";
import { Act, go, IconButton, Header as PageHeader } from "../shared/ui";
import { READ_ONLY, readOnly } from "./access";
import { type Execution, patternByHash } from "./activity";
import { bytes, count, millis } from "./format";

export function Header({
  art,
  ...props
}: Omit<ComponentProps<typeof PageHeader>, "art"> & { art: ArtName }) {
  return <PageHeader {...props} art={<Art name={art} size={52} />} />;
}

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

export const sqlPath = (sql: string) => `/sql?sql=${encodeURIComponent(sql)}`;
export const oneLine = (sql: string) => sql.replace(/\s+/g, " ");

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
    <span className="ck-bar" data-tone={tone} role="img" aria-label={label}>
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
    <dl className="ck-tiles">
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

/**
 * How much of a table's index a query had to read, from the `SelectedMarks`
 * and `SelectedMarksTotal` counters in the query log.
 */
export function Granules({ marks }: { marks: [number, number] }) {
  const [selected, total] = marks;
  if (!total) return <small>-</small>;
  const share = selected / total;
  const text = `${selected.toLocaleString("en")} of ${total.toLocaleString("en")} granules read`;
  return (
    <span className="ck-granules" title={text}>
      <Bar
        share={share}
        tone={share > 0.95 ? "bad" : share > 0.4 ? "warn" : "good"}
        label={text}
      />
      <small>
        {share > 0.995
          ? "All"
          : share < 0.001
            ? "<0.1%"
            : `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`}
      </small>
    </span>
  );
}

/** One query-log record in a list. */
export function Executions({
  items,
  compact = false,
}: {
  items: readonly Execution[];
  compact?: boolean;
}) {
  return (
    <div
      className="ax-table ck-executions"
      data-compact={compact}
      data-dsui-scroll
    >
      <div className="ax-thead">
        <span />
        <span>Started</span>
        {compact ? null : <span>Query</span>}
        <span>User</span>
        <span>Duration</span>
        <span>Read</span>
        <span>Memory</span>
      </div>
      {items.map((item) => (
        <Row key={item.id} to={`/queries/${item.id}`}>
          <Dot
            tone={item.error ? "failed" : "success"}
            label={item.error ? item.error.name : "Succeeded"}
          />
          <span className="ck-time">{stampSeconds(item.at)}</span>
          {compact ? null : (
            <span className="ax-two ck-two">
              <code>{oneLine(patternByHash.get(item.hash)?.sample ?? "")}</code>
              {item.error ? <em>{item.error.name}</em> : null}
            </span>
          )}
          <span className="ck-two">
            <span>{item.user}</span>
            <small>
              {compact && item.error ? item.error.name : item.client}
            </small>
          </span>
          <span>{millis(item.ms)}</span>
          <span className="ck-two">
            <span>{count(item.readRows)} rows</span>
            <small>{bytes(item.readBytes)}</small>
          </span>
          <span>{bytes(item.memory)}</span>
        </Row>
      ))}
    </div>
  );
}

/** A change to the server: confirmed first, refused on a read-only connection. */
export function Change({
  icon,
  label,
  title,
  description,
  iconOnly,
  variant,
}: ComponentProps<typeof Act>) {
  if (!readOnly)
    return (
      <Act
        icon={icon}
        label={label}
        title={title}
        description={description}
        iconOnly={iconOnly}
        variant={variant}
      />
    );
  return (
    <Tooltip label={READ_ONLY}>
      <Button
        variant={iconOnly ? "ghost" : "secondary"}
        size={iconOnly ? "icon" : undefined}
        aria-label={label}
        aria-disabled
        onClick={(event) => event.stopPropagation()}
      >
        <Glyph name={icon} />
        {iconOnly ? null : label}
      </Button>
    </Tooltip>
  );
}

/** A change that loses data asks for the target's name. */
export function TypedConfirm({
  title,
  description,
  expected,
  confirm,
  onClose,
}: {
  title: string;
  description: string;
  expected: string;
  confirm: string;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={title}
      description={description}
    >
      <form
        className="ax-app ax-modal ax-form ck-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (typed !== expected) return;
          notify.success(`${confirm}: done (prototype)`);
          onClose();
        }}
      >
        <label className="ax-field">
          <span>
            Type <code>{expected}</code> to confirm
          </span>
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <footer>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={typed !== expected}>
            {confirm}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

export function OpenButton({
  path,
  label,
  icon = "external",
}: {
  path: string;
  label: string;
  icon?: GlyphName;
}) {
  return <IconButton icon={icon} label={label} onClick={() => go(path)} />;
}
