import type { AnyActionDefinition } from "../../action";
import type { DataSource } from "../../resource";
import { defineComponent } from "../define";
import type { PageNode } from "../nodes";
import type { DialogSpec } from "./dialog";
import type { ServerPagination } from "./paging";

export interface TableColumn {
  id: string;
  label: string;
  /**
   * `datetime` shows a zoned timestamp in the user's settings. In a `records`
   * table, `history` draws recent runs from a list of
   * `{ label, tone, startedAt, durationMs }`, oldest first. `status` is a
   * state shown as a labeled pill. `bar` draws a duration from
   * `{ ms, since?, note? }` against the longest on the page; `since` counts a
   * run still going, and `note` stands in for a time not there yet.
   */
  format?:
    | "datetime"
    | "duration"
    | "progress"
    | "eta"
    | "history"
    | "status"
    | "bar"
    /**
     * One bar divided into parts, with words under it, from
     * `{ label, segments: [{ label, tone, value }] }`.
     */
    | "split"
    /** The hour and minute, for rows grouped by day. */
    | "time"
    /** A value read only when asked for; see `reveal`. */
    | "reveal";
  renderCell?: PageNode | readonly PageNode[];
  /** The rest apply to a `records` table. */
  /** Shows a `datetime` to the second. */
  seconds?: boolean;
  /** A field holding the tone of a `status` or `bar` cell. */
  tone?: string;
  /** Marks the column that names the record, when it is not the first. */
  strong?: boolean;
  /**
   * A mark before the value: the image URL in `field`, or the `fallback`
   * icon when that is empty.
   */
  image?: {
    field: string;
    fallback: string;
    /** A field naming each row's own fallback icon. */
    fallbackField?: string;
  };
  /** Field holding a small icon name and its accessible description. */
  icon?: { field: string; label: string };
  /** A field shown where the value is missing, such as "No events yet". */
  empty?: string;
  /** A field with a person's name, shown by its first letters when set. */
  avatar?: string;
  /** A field with the tone of a dot before the value; empty for none. */
  dot?: string;
  /** Pressing the value sets this filter of the paged source to it. */
  pick?: string;
  /** Opens a page about the value. */
  link?: TableRowLink;
  /**
   * For `reveal`: the resource that returns `{ value }`, and its input read
   * from the row. Nothing is requested until the reader asks.
   */
  reveal?: { resourceId: string; input: Record<string, string> };
  /** A field shown under the value. */
  detail?: { field: string; format?: "milliseconds"; tone?: string };
  /**
   * A field holding the record's tags. With `filter`, pressing a tag sets
   * that filter of the paged source.
   */
  tags?: { field: string; filter?: string };
  /** Sent as the source's `sort` input when its heading is pressed. */
  sort?: string;
  /** A CSS grid track, such as `"minmax(220px, 2fr)"` or `"130px"`. */
  width?: string;
  mono?: boolean;
}

export interface TableRowLink {
  path: string;
  params: Record<string, string>;
  /**
   * A field holding the row's whole path, for a list whose rows lead to
   * unlike pages, such as folders and what is in them. It replaces `path`.
   */
  field?: string;
}

export interface TableRowAction {
  label: string;
  /** Opens a modal with the row as context, such as an edit form. */
  dialog?: DialogSpec;
  icon?: string;
  variant?: "primary" | "secondary" | "danger";
  /** Copies `row[field]` to the clipboard instead of running a server action. */
  copy?: { field: string; label?: string };
  action?: AnyActionDefinition | string;
  link?: TableRowLink;
  input?: Record<string, string>;
  successLink?: TableRowLink;
  /** The action answers `{ filename, base64 }`, which the browser saves. */
  download?: boolean;
  confirmation?: {
    title: string;
    description: string;
    confirmLabel?: string;
  };
  when?: {
    field: string;
    equals?: string | number | boolean;
    notEquals?: string | number | boolean;
  };
  disabledWhen?: {
    field: string;
    equals?: string | number | boolean;
    notEquals?: string | number | boolean;
  };
}

export interface TableRowMenuAction {
  label: string;
  /** Copies `row[field]` to the clipboard instead of running a server action. */
  copy?: { field: string; label?: string };
  action?: AnyActionDefinition | string;
  input?: Record<string, string>;
  link?: TableRowLink;
  successLink?: TableRowLink;
  confirmation?: {
    title: string;
    description: string;
    confirmLabel?: string;
  };
  when?: {
    field: string;
    equals?: string | number | boolean;
    notEquals?: string | number | boolean;
  };
}

export interface TableFilter {
  field: string;
  label: string;
  options: readonly { label: string; value: string }[];
}

export type PageTableRowLink = {
  path: string;
  params: Record<string, string>;
};

export type PageTableRowAction = {
  label: string;
  variant?: "primary" | "secondary" | "danger";
  action: {
    actionId: string;
    input?: Record<string, string>;
  };
  successLink?: PageTableRowLink;
  confirmation?: {
    title: string;
    description: string;
    confirmLabel?: string;
  };
  when?: {
    field: string;
    equals?: string | number | boolean;
    notEquals?: string | number | boolean;
  };
  disabledWhen?: {
    field: string;
    equals?: string | number | boolean;
    notEquals?: string | number | boolean;
  };
};

export interface TableProps {
  /**
   * Fetches one page at a time. Use it for tables that grow without limit.
   * Sorting and filtering in the browser are then unavailable.
   */
  paged?: ServerPagination;
  source?: DataSource;
  columnsSource?: DataSource;
  data?: readonly Record<string, unknown>[];
  columns?: readonly TableColumn[];
  /**
   * `records` is a list of the tool's things, such as DAGs: rows of one
   * height with a state dot, tags, run history and icon actions. It needs
   * `columns`.
   */
  variant?: "default" | "data" | "records";
  /** Singular noun for a `records` table, such as `"DAG"`. */
  noun?: string;
  /** Fields holding the state of a record in a `records` table. */
  rowStatus?: { label: string; tone: string };
  rowLink?: TableRowLink;
  rowActions?: readonly TableRowAction[];
  /** A heading inside a `records` table's frame, such as "Events". */
  title?: string;
  /** Optional action beside the heading. */
  titleAction?: PageNode;
  /** Keeps a `records` row's actions in one menu, not as icons. */
  rowMenu?: boolean;
  /** The column whose day heads each group of a `records` table's rows. */
  groupByDay?: string;
  actions?: readonly TableRowMenuAction[];
  searchable?: boolean;
  filters?: readonly TableFilter[];
  pageSize?: number;
}

export interface TableNode {
  readonly kind: "table";
  readonly props: TableProps;
}

export const Table = defineComponent<TableProps>({
  id: "table",
  path: "./ui/table",
});
