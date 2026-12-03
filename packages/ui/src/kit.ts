/**
 * The contract between the host and extension bundles: what the third argument
 * of `createComponents` holds.
 *
 * A bundle that imported the components would carry its own copy of React, and
 * hooks fail with two copies on one page. So the host passes them in, and an
 * extension imports only these types. This file stays free of implementations,
 * so that importing it never pulls component sources into an extension.
 *
 * This is a public contract: add to it freely, but change or remove with care.
 */
import type {
  ButtonHTMLAttributes,
  ComponentProps,
  ComponentType,
  ReactElement,
  ReactNode,
} from "react";

export type SelectOption = {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  disabled?: boolean;
};

export type SelectProps = {
  id?: string;
  name?: string;
  ariaLabel?: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  options: readonly SelectOption[];
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  /** `ghost` drops the frame, for toolbars. */
  variant?: "default" | "ghost";
  size?: "default" | "small";
};

export type TooltipProps = {
  label: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  /** One element that can take focus and a ref, such as a button. */
  children: ReactElement;
};

export type MenuItem = {
  label: string;
  icon?: ReactNode;
  tone?: "default" | "danger";
  disabled?: boolean;
  onSelect: () => void;
};

export type MenuProps = {
  /** The button that opens the menu. */
  trigger: ReactElement;
  items: readonly MenuItem[];
  align?: "start" | "end";
};

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Names the object, such as "Pause daily_revenue?". */
  title: string;
  /** What happens, including side effects. */
  description: string;
  /** Repeats the verb, such as "Pause DAG". */
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
  onConfirm: () => unknown;
};

export type ModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Defaults to false, so typed input is not lost by a stray click. */
  closeOnOutsideClick?: boolean;
  children: ReactNode;
};

export type NotifyOptions = {
  /** Calls with the same id update one toast. */
  id?: string;
  description?: string;
  /** Offered on errors, such as a safe retry. */
  action?: { label: string; onClick: () => void };
};

export type Notify = {
  success(message: string, options?: Omit<NotifyOptions, "action">): void;
  error(message: string, options?: NotifyOptions): void;
  dismiss(id: string): void;
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "secondary" | "ghost" | "danger";
  size?: "default" | "small" | "icon";
};

export type PageHeadingProps = {
  /** URL of the page's artwork. */
  art?: string;
  title: string;
  /** A line under the title. */
  subtitle?: ReactNode;
  /** The way back, above the title. */
  crumbs?: readonly { label: string; onOpen: () => void }[];
  actions?: ReactNode;
};

export type PanelProps = {
  title?: ReactNode;
  /** A link, a button or a switch at the end of the title's line. */
  aside?: ReactNode;
  /** Content that draws to the frame's edge, such as a list of rows. */
  flush?: boolean;
  children: ReactNode;
};

export type TabListProps = {
  items: readonly { label: string; count?: number; tone?: string }[];
  /** The chosen tab's position. */
  selected: number;
  onSelect: (index: number) => void;
};

export type SegmentsProps<T extends string = string> = {
  /** What is being chosen, for screen readers. */
  label: string;
  value: T;
  options: readonly {
    value: T;
    label: string;
    count?: number;
    tone?: string;
  }[];
  onChange: (value: T) => void;
};

export type ToolbarProps = { children: ReactNode };

export type SearchFieldProps = {
  /** Placeholder and accessible name. */
  label: string;
  value: string;
  onChange: (value: string) => void;
};

export type RecordColumn<T> = {
  id: string;
  header?: ReactNode;
  /** A grid track, such as `120px` or `minmax(200px, 1fr)`. */
  width: string;
  cell: (item: T) => ReactNode;
};

export type RecordRowsProps<T> = {
  items: readonly T[];
  columns: readonly RecordColumn<T>[];
  keyOf: (item: T) => string;
  /** Without it a row only shows. */
  onOpen?: (item: T) => void;
  /** The row's accessible name. */
  labelOf?: (item: T) => string;
  /** Below this the table scrolls sideways. */
  minWidth?: number;
};

export type StoryTone =
  | "error"
  | "warning"
  | "good"
  | "ai"
  | "code"
  | "neutral";

export type StoryGlyph =
  | "declared"
  | "alert"
  | "signal"
  | "recovered"
  | "status"
  | "sev"
  | "commander"
  | "title"
  | "note"
  | "investigation"
  | "finding"
  | "notice"
  | "failed"
  | "code"
  | "database"
  | "run"
  | "zap"
  | "layers"
  | "pullRequest";

export type StoryMoment = {
  /** Keeps a row's identity when two share a time and a title. */
  id?: string;
  at: Date;
  title: string;
  body?: ReactNode;
  tone: StoryTone;
  glyph: StoryGlyph;
  /** A link or button under the text. Not for entries that are selectable. */
  action?: ReactNode;
  /** Chips at the end of the row. */
  end?: ReactNode;
  /** Makes the whole entry a button. */
  onSelect?: () => void;
  selected?: boolean;
  nested?: boolean;
};

export type StoryProps = {
  moments: readonly StoryMoment[];
  /** What "Today" is measured from. */
  now?: Date;
};

export type UiKit = {
  readonly Story: ComponentType<StoryProps>;
  readonly Button: ComponentType<ButtonProps>;
  readonly Input: ComponentType<ComponentProps<"input">>;
  readonly PageHeading: ComponentType<PageHeadingProps>;
  readonly Panel: ComponentType<PanelProps>;
  readonly TabList: ComponentType<TabListProps>;
  readonly Segments: <T extends string>(props: SegmentsProps<T>) => ReactNode;
  readonly Toolbar: ComponentType<ToolbarProps>;
  readonly SearchField: ComponentType<SearchFieldProps>;
  readonly RecordRows: <T>(props: RecordRowsProps<T>) => ReactNode;
  readonly Select: ComponentType<SelectProps>;
  readonly Tooltip: ComponentType<TooltipProps>;
  readonly Menu: ComponentType<MenuProps>;
  readonly ConfirmDialog: ComponentType<ConfirmDialogProps>;
  readonly Modal: ComponentType<ModalProps>;
  /** Shared with the host, so extension toasts join the same stack. */
  readonly notify: Notify;
};
