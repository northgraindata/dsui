import { Button, notify, Tooltip } from "@northgraindata/dsui-ui";
import { type ComponentProps, type ReactNode, useState } from "react";
import { bytes, count, millis } from "../shared/format";
import { Glyph, type GlyphName } from "../shared/glyphs";
import { FormDialog } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { Bar, Dot, oneLine } from "../shared/records";
import { stampSeconds } from "../shared/time";
import { Act, go, IconButton } from "../shared/ui";
import { READ_ONLY, readOnly } from "./access";
import { type Execution, patternByHash } from "./activity";

export { ArtHeader as Header } from "../shared/record-parts";

export const sqlPath = (sql: string) => `/sql?sql=${encodeURIComponent(sql)}`;

export { Bar, copy, Dot, oneLine, Pill, Tiles } from "../shared/records";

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

const startedAt: Field<Execution> = {
  id: "started",
  header: "Started",
  width: "118px",
  cell: (item) => <span className="rx-time">{stampSeconds(item.at)}</span>,
};

const executionFields = (compact: boolean): Field<Execution>[] => [
  {
    id: "state",
    width: "8px",
    cell: (item) => (
      <Dot
        tone={item.error ? "failed" : "success"}
        label={item.error ? item.error.name : "Succeeded"}
      />
    ),
  },
  compact ? { ...startedAt, width: "minmax(130px, 1fr)" } : startedAt,
  ...(compact
    ? []
    : [
        {
          id: "query",
          header: "Query",
          width: "minmax(200px, 1fr)",
          cell: (item: Execution) => (
            <span className="rx-two">
              <code>{oneLine(patternByHash.get(item.hash)?.sample ?? "")}</code>
              {item.error ? <em>{item.error.name}</em> : null}
            </span>
          ),
        },
      ]),
  {
    id: "user",
    header: "User",
    width: compact ? "190px" : "128px",
    cell: (item) => (
      <span className="rx-two">
        <span>{item.user}</span>
        <small>{compact && item.error ? item.error.name : item.client}</small>
      </span>
    ),
  },
  {
    id: "duration",
    header: "Duration",
    width: "74px",
    cell: (item) => millis(item.ms),
  },
  {
    id: "read",
    header: "Read",
    width: compact ? "120px" : "92px",
    cell: (item) => (
      <span className="rx-two">
        <span>{count(item.readRows)} rows</span>
        <small>{bytes(item.readBytes)}</small>
      </span>
    ),
  },
  {
    id: "memory",
    header: "Memory",
    width: compact ? "90px" : "74px",
    cell: (item) => bytes(item.memory),
  },
];

/** One query-log record in a list. */
export function Executions({
  items,
  compact = false,
}: {
  items: readonly Execution[];
  compact?: boolean;
}) {
  return (
    <RecordTable
      className="ck-executions"
      items={items}
      fields={executionFields(compact)}
      keyOf={(item) => item.id}
      to={(item) => `/queries/${item.id}`}
      minWidth={compact ? 700 : 860}
    />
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
    <FormDialog
      title={title}
      description={description}
      confirm={confirm}
      ready={typed === expected}
      onSubmit={() => notify.success(`${confirm}: done (prototype)`)}
      onClose={onClose}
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
    </FormDialog>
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
