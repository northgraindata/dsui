/*
 * A list of records of the tool, such as DAGs: a state dot, a name with its
 * tags, values with a second line, recent runs and icon actions, in rows of
 * one height.
 */

import { Tooltip } from "@northgraindata/dsui-ui";
import {
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useState,
} from "react";
import type {
  TableColumn,
  TableProps,
  TableRowAction,
} from "../primitives/table";
import type { ComponentProps } from "../runtime";
import { copyText } from "./clipboard";
import { WorkbenchIcon } from "./icons";
import { ActionMenu } from "./list-menus";
import { LiveDuration } from "./live-duration";
import { Mark } from "./mark";
import { useDisplayPreferences } from "./preferences";
import {
  dayLabel,
  exactDuration,
  roughDuration,
  shortStamp,
  timeOfDay,
} from "./record-format";
import { keysOf } from "./record-identity";
import { RevealCell, type Revealed, RevealedValue } from "./record-reveal";
import {
  isRowActionDisabled,
  matchesWhen,
  performRowAction,
  resolveLink,
  rowHref,
} from "./row-action";
import { History } from "./run-history";
import { SpecDialog } from "./spec-dialog";
import { SplitBar } from "./split-bar";
import { StatusPill } from "./status-pill";
import { useAction } from "./use-action";

type Row = Record<string, unknown>;

const text = (value: unknown) =>
  value === null || value === undefined || value === ""
    ? "-"
    : Array.isArray(value)
      ? value.join(", ") || "-"
      : String(value);

/** Two tags keep rows one height; the rest are listed on hover or focus. */
const TAGS_SHOWN = 2;

interface Pick {
  filter: string;
  value: string;
}

type TagItem =
  | string
  | { label: string; value?: string; icon?: string; color?: string };

function normalizeTag(item: TagItem) {
  return typeof item === "string"
    ? { label: item, value: item }
    : { ...item, value: item.value ?? item.label };
}

function Tags({
  tags,
  filter,
  onPick,
}: {
  tags: readonly TagItem[];
  filter?: string;
  onPick?: (pick: Pick) => void;
}) {
  const normalized = tags.map(normalizeTag);
  const rest = normalized.slice(TAGS_SHOWN);
  const chip = (tag: ReturnType<typeof normalizeTag>) => {
    const style = tag.color
      ? ({ "--dsui-tag": tag.color } as React.CSSProperties)
      : undefined;
    const body = (
      <>
        {tag.icon ? <img src={tag.icon} width={13} height={13} alt="" /> : null}
        <span>{tag.label}</span>
      </>
    );
    return filter && onPick ? (
      <button
        type="button"
        key={`${tag.value}:${tag.label}`}
        className="dsui-record-tag"
        style={style}
        title={`Show only ${tag.label}`}
        onClick={(event) => {
          event.stopPropagation();
          onPick({ filter, value: tag.value });
        }}
      >
        {body}
      </button>
    ) : (
      <span
        key={`${tag.value}:${tag.label}`}
        className="dsui-record-tag"
        style={style}
      >
        {body}
      </span>
    );
  };
  return (
    <span className="dsui-record-tags">
      {normalized.slice(0, TAGS_SHOWN).map(chip)}
      {rest.length ? (
        <Tooltip label={rest.map((t) => t.label).join(", ")}>
          <button
            type="button"
            className="dsui-record-tag"
            aria-label={`${rest.length} more tags: ${rest.map((t) => t.label).join(", ")}`}
            onClick={(event) => event.stopPropagation()}
          >
            +{rest.length}
          </button>
        </Tooltip>
      ) : null}
    </span>
  );
}

interface BarValue {
  ms: number | null;
  since?: string;
  note?: string;
  /** Writes the exact time, `00:05:26`, ahead of the bar. */
  clock?: boolean;
}

/** How long a bar's run has taken: so far, while it is still going. */
function barMs(value: unknown): number {
  const bar = (value ?? {}) as BarValue;
  if (bar.since) return Math.max(0, Date.now() - Date.parse(bar.since));
  return bar.ms ?? 0;
}

function DurationBar({
  value,
  tone,
  longest,
}: {
  value: unknown;
  tone: string;
  longest: number;
}) {
  const bar = (value ?? {}) as BarValue;
  const ms = barMs(value);
  const label = bar.note
    ? bar.note
    : bar.since
      ? `${roughDuration(ms)} so far`
      : bar.ms === null || bar.ms === undefined
        ? "-"
        : roughDuration(ms);
  const drawn = (
    <i
      data-tone={tone}
      // The longest takes a little over half the cell; the label follows.
      style={{
        width: `${longest ? (ms / longest) * (bar.clock ? 40 : 55) : 0}%`,
      }}
    />
  );
  if (bar.clock)
    return (
      <span className="dsui-record-bar">
        <code>{ms ? exactDuration(ms) : "-"}</code>
        {ms ? drawn : null}
      </span>
    );
  return (
    <span className="dsui-record-bar">
      {drawn}
      <small>{label}</small>
    </span>
  );
}

/** What a cell shows beside or around its value. */
function Dressed({
  column,
  row,
  onPick,
  onOpen,
  children,
}: {
  column: TableColumn;
  row: Row;
  onPick?: (pick: Pick) => void;
  onOpen: (path: string) => void;
  children: ReactNode;
}) {
  const raw = row[column.id];
  const present = raw !== null && raw !== undefined && raw !== "";
  const dot = column.dot ? String(row[column.dot] ?? "") : "";
  const person = column.avatar ? String(row[column.avatar] ?? "") : "";
  const href =
    column.link && present
      ? resolveLink(column.link.path, column.link.params, row)
      : null;
  const content = (
    <>
      {column.icon && row[column.icon.field] ? (
        <Tooltip label={String(row[column.icon.label] ?? "")}>
          <span
            className="dsui-record-kind"
            role="img"
            aria-label={String(row[column.icon.label] ?? "")}
          >
            <WorkbenchIcon name={String(row[column.icon.field])} size={13} />
          </span>
        </Tooltip>
      ) : null}
      {column.image ? (
        <Mark
          image={String(row[column.image.field] ?? "")}
          fallback={String(
            row[column.image.fallbackField ?? ""] ?? column.image.fallback,
          )}
        />
      ) : null}
      {person ? (
        <span className="dsui-record-avatar" aria-hidden="true">
          {person.slice(0, 2)}
        </span>
      ) : null}
      {dot ? (
        <i className="dsui-record-state" data-tone={dot} aria-hidden="true" />
      ) : null}
      {children}
    </>
  );
  if (href)
    return (
      <button
        type="button"
        className="dsui-record-dressed"
        data-link=""
        onClick={(event) => {
          event.stopPropagation();
          onOpen(href);
        }}
      >
        {content}
      </button>
    );
  if (column.pick && present && onPick)
    return (
      <button
        type="button"
        className="dsui-record-dressed"
        title={`Show only ${String(raw)}`}
        onClick={(event) => {
          event.stopPropagation();
          onPick({ filter: column.pick as string, value: String(raw) });
        }}
      >
        {content}
      </button>
    );
  return column.image || column.icon || person || dot ? (
    <span className="dsui-record-dressed">{content}</span>
  ) : (
    children
  );
}

function Cell({
  column,
  row,
  longest,
  onPick,
}: {
  column: TableColumn;
  row: Row;
  /** The longest duration on the page, for `bar` cells. */
  longest: number;
  onPick?: (pick: Pick) => void;
}) {
  const settings = useDisplayPreferences();
  const value = row[column.id];
  const tone = column.tone ? text(row[column.tone]) : "muted";
  if (column.format === "history") return <History value={value} />;
  if (column.format === "split") return <SplitBar value={value} />;
  if (column.format === "bar")
    return <DurationBar value={value} tone={tone} longest={longest} />;
  if (column.format === "status")
    return <StatusPill tone={tone} label={text(value)} />;
  if (column.format === "duration") {
    if (value && typeof value === "object" && "label" in value) {
      const dur = value as {
        since?: unknown;
        active?: boolean;
        label?: unknown;
      };
      if (dur.active !== false && dur.since)
        return <LiveDuration startedAt={dur.since} active />;
      return <span>{text(dur.label)}</span>;
    }
    return <span>{text(value)}</span>;
  }
  // An empty stand-in leaves the cell blank, where a dash would say nothing.
  const missing =
    column.empty && !value ? String(row[column.empty] ?? "-") : undefined;
  const shown =
    missing !== undefined
      ? missing
      : column.format === "datetime"
        ? shortStamp(String(value ?? ""), settings, new Date(), column.seconds)
        : column.format === "time"
          ? timeOfDay(String(value ?? ""), settings)
          : text(value);
  const detail = column.detail ? row[column.detail.field] : undefined;
  const second =
    column.detail?.format === "milliseconds"
      ? typeof detail === "number"
        ? roughDuration(detail)
        : ""
      : detail
        ? String(detail)
        : "";
  const tags = column.tags ? row[column.tags.field] : undefined;
  const tagItems = Array.isArray(tags) ? (tags as TagItem[]) : [];
  const main = column.mono ? <code>{shown}</code> : <span>{shown}</span>;
  if (!(second || column.tags)) return main;
  if (!second && tagItems.length && (value === undefined || value === null)) {
    return (
      <Tags tags={tagItems} filter={column.tags?.filter} onPick={onPick} />
    );
  }
  return (
    <span className="dsui-record-two">
      {main}
      {second ? (
        <small
          data-tone={
            column.detail?.tone
              ? String(row[column.detail.tone] ?? "")
              : undefined
          }
        >
          {second}
        </small>
      ) : null}
      {tagItems.length ? (
        <Tags tags={tagItems} filter={column.tags?.filter} onPick={onPick} />
      ) : null}
    </span>
  );
}

function IconAction({
  client,
  row,
  spec,
  name,
  onDialog,
  onDone,
}: {
  client: ComponentProps["client"];
  row: Row;
  spec: TableRowAction;
  name: string;
  onDialog: (spec: TableRowAction) => void;
  onDone: () => void;
}) {
  const { run, pending, failed, dialog } = useAction();
  return (
    <>
      <Tooltip label={spec.label}>
        <button
          type="button"
          className="dsui-record-action"
          data-icon={spec.icon}
          aria-label={`${spec.label} ${name}`}
          aria-busy={pending}
          data-state={failed ? "error" : undefined}
          disabled={pending || isRowActionDisabled(row, spec.disabledWhen)}
          onClick={() => {
            if (spec.copy) {
              copyText(
                String(row[spec.copy.field] ?? ""),
                spec.copy.label ?? spec.label,
              );
              return;
            }
            if (spec.dialog) {
              onDialog(spec);
              return;
            }
            run({
              id: `action:${spec.label}:${name}`,
              label: spec.label,
              confirmation: spec.confirmation,
              values: row,
              destructive: spec.variant === "danger",
              perform: () => performRowAction(client, spec, row, onDone),
            });
          }}
        >
          <WorkbenchIcon name={spec.icon ?? "play"} size={15} />
        </button>
      </Tooltip>
      {dialog}
    </>
  );
}

/** A row's actions in one menu. */
function RowMenu({
  client,
  row,
  actions,
  name,
  onDialog,
  onDone,
}: {
  client: ComponentProps["client"];
  row: Row;
  actions: readonly TableRowAction[];
  name: string;
  onDialog: (spec: TableRowAction) => void;
  onDone: () => void;
}) {
  const { run, pending, dialog } = useAction();
  return (
    <>
      <ActionMenu
        title={name}
        row={row}
        actions={actions}
        disabled={pending}
        onRun={(spec) => {
          if (spec.copy) {
            copyText(
              String(row[spec.copy.field] ?? ""),
              spec.copy.label ?? spec.label,
            );
            return;
          }
          if (spec.dialog) {
            onDialog(spec);
            return;
          }
          run({
            id: `action:${spec.label}:${name}`,
            label: spec.label,
            confirmation: spec.confirmation,
            values: row,
            destructive: spec.variant === "danger",
            perform: () => performRowAction(client, spec, row, onDone),
          });
        }}
      />
      {dialog}
    </>
  );
}

const widthOf = (column: TableColumn, first: boolean) =>
  column.width ?? (first ? "minmax(220px, 2fr)" : "minmax(110px, 1fr)");

/** The space between columns and beside the first and last, as in the CSS. */
const GAP = 14;
const EDGES = 32;

/**
 * The narrowest the table can be: each track's first pixel value, which is its
 * minimum in `minmax()`. Below it the
 * table scrolls; above it long values are cut short, never widening it.
 */
const narrowest = (tracks: readonly string[]) =>
  tracks.reduce(
    (sum, track) => sum + Number(/(\d+)px/.exec(track)?.[1] ?? 0),
    EDGES + GAP * Math.max(0, tracks.length - 1),
  );

/** Where the listed records are, with the way back up. */
export function RecordTrail({
  trail,
  onOpen,
}: {
  trail: readonly { label: string; link?: string }[];
  onOpen: (path: string) => void;
}) {
  return (
    <nav className="dsui-record-trail" aria-label="Location">
      {trail.map(({ label, link }, index) => (
        <Fragment key={link ?? label}>
          {index ? <i aria-hidden="true">/</i> : null}
          {link ? (
            <button
              type="button"
              aria-current={index === trail.length - 1}
              onClick={() => onOpen(link)}
            >
              {label}
            </button>
          ) : (
            <span>{label}</span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}

export function RecordTable({
  client,
  renderNode,
  props,
  columns,
  rows,
  sort,
  onSort,
  onPick,
  onDone,
}: {
  client: ComponentProps["client"];
  renderNode: ComponentProps["renderNode"];
  props: TableProps;
  columns: readonly TableColumn[];
  rows: readonly Row[];
  /** The order the source was asked for; empty for its default. */
  sort: string;
  /** Absent where the source cannot sort. */
  onSort?: (sort: string) => void;
  onPick?: (pick: Pick) => void;
  onDone: () => void;
}) {
  const { rowStatus, rowLink, rowActions = [], rowMenu } = props;
  const settings = useDisplayPreferences();
  const [form, setForm] = useState<{ spec: TableRowAction; row: Row }>();
  /** The rows whose value the reader asked for, by their identity. */
  const [revealed, setRevealed] = useState<Record<string, Revealed>>({});
  const dayOf = (row: Row) =>
    props.groupByDay
      ? dayLabel(String(row[props.groupByDay] ?? ""), settings)
      : "";
  // Each row keeps a slot for every action that can apply to any row.
  const actionSlots = Math.max(
    0,
    ...rows.map(
      (row) => rowActions.filter((spec) => matchesWhen(row, spec.when)).length,
    ),
  );
  const tracks = [
    ...(rowStatus ? ["12px"] : []),
    ...columns.map((column, at) => widthOf(column, at === 0)),
    ...(actionSlots ? [`${(rowMenu ? 1 : actionSlots) * 32}px`] : []),
  ];
  const named = Math.max(
    0,
    columns.findIndex((column) => column.strong),
  );
  const keys = keysOf(rows, props);
  const longest = Math.max(
    0,
    ...columns
      .filter((column) => column.format === "bar")
      .flatMap((column) => rows.map((row) => barMs(row[column.id]))),
  );
  const defaultSort = columns.find((column) => column.sort)?.sort;
  const heading = (column: TableColumn): ReactNode => {
    if (!(column.sort && onSort)) return column.label;
    const active = (sort || defaultSort) === column.sort;
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => onSort(column.sort as string)}
      >
        {column.label}
        {active ? <span aria-hidden="true"> ↓</span> : null}
      </button>
    );
  };
  return (
    <div className="dsui-records-scroll" data-dsui-scroll>
      <div
        className="dsui-records-body"
        data-grouped={props.groupByDay ? "" : undefined}
        style={{
          minWidth: narrowest(tracks),
          ["--dsui-record-columns" as string]: tracks.join(" "),
        }}
      >
        {columns.some((column) => column.label) ? (
          <div className="dsui-records-head">
            {rowStatus ? <span /> : null}
            {columns.map((column) => (
              <span
                key={column.id}
                data-dot={column.dot || column.icon ? "" : undefined}
              >
                {heading(column)}
              </span>
            ))}
            {actionSlots ? <span /> : null}
          </div>
        ) : null}
        {rows.map((row, index) => {
          const name = text(row[columns[named]?.id ?? ""]);
          const href = rowLink ? rowHref(rowLink, row) : null;
          const label = rowStatus ? text(row[rowStatus.label]) : "";
          // Only a row that leads somewhere behaves like a link.
          const link = href
            ? {
                role: "link",
                tabIndex: 0,
                "aria-label": name,
                onClick: (event: MouseEvent) => {
                  // A press inside a row's own control is that control's.
                  const own = (event.target as Element).closest(
                    "button, a, [role=menu], [role=alertdialog], [role=dialog]",
                  );
                  if (!own) client.navigate(href);
                },
                onKeyDown: (event: KeyboardEvent) => {
                  if (
                    event.key === "Enter" &&
                    event.target === event.currentTarget
                  )
                    client.navigate(href);
                },
              }
            : {};
          const identity = keys[index] as string;
          const day = dayOf(row);
          const previous = rows[index - 1];
          const secret = columns.find((column) => column.reveal);
          const open = revealed[identity];
          const record = (
            <div
              data-state={rowStatus ? text(row[rowStatus.tone]) : undefined}
              className="dsui-record"
              {...link}
            >
              {rowStatus ? (
                <Tooltip label={label}>
                  <span
                    className="dsui-record-dot"
                    data-tone={text(row[rowStatus.tone])}
                    role="img"
                    aria-label={label}
                  />
                </Tooltip>
              ) : null}
              {columns.map((column, at) => (
                <span
                  key={column.id}
                  className="dsui-record-cell"
                  // Under day headings no column names the record.
                  data-name={at === named && !props.groupByDay ? "" : undefined}
                >
                  {column.reveal ? (
                    <RevealCell
                      client={client}
                      spec={column.reveal}
                      row={row}
                      name={name}
                      state={open}
                      onChange={(next) =>
                        setRevealed((now) => {
                          const { [identity]: _, ...rest } = now;
                          return next ? { ...rest, [identity]: next } : rest;
                        })
                      }
                    />
                  ) : (
                    <Dressed
                      column={column}
                      row={row}
                      onPick={onPick}
                      onOpen={(path) => client.navigate(path)}
                    >
                      <Cell
                        column={column}
                        row={row}
                        longest={longest}
                        onPick={onPick}
                      />
                    </Dressed>
                  )}
                </span>
              ))}
              {actionSlots ? (
                <span className="dsui-record-actions">
                  {rowMenu &&
                  rowActions.some((spec) => matchesWhen(row, spec.when)) ? (
                    <RowMenu
                      client={client}
                      row={row}
                      name={name}
                      actions={rowActions.filter((spec) =>
                        matchesWhen(row, spec.when),
                      )}
                      onDialog={(spec) => setForm({ spec, row })}
                      onDone={onDone}
                    />
                  ) : rowMenu ? null : (
                    rowActions
                      .filter((spec) => matchesWhen(row, spec.when))
                      .map((spec) => (
                        <IconAction
                          key={spec.label}
                          client={client}
                          row={row}
                          spec={spec}
                          name={name}
                          onDialog={(chosen) => setForm({ spec: chosen, row })}
                          onDone={onDone}
                        />
                      ))
                  )}
                </span>
              ) : null}
            </div>
          );
          return (
            <Fragment key={identity}>
              {day && (!previous || dayOf(previous) !== day) ? (
                <p className="dsui-record-day">{day}</p>
              ) : null}
              {record}
              {secret && open ? (
                <RevealedValue state={open} name={name} />
              ) : null}
            </Fragment>
          );
        })}
      </div>
      {form?.spec.dialog ? (
        <SpecDialog
          spec={form.spec.dialog}
          values={form.row}
          onClose={() => {
            setForm(undefined);
            onDone();
          }}
          client={client}
          renderNode={renderNode}
        />
      ) : null}
    </div>
  );
}
