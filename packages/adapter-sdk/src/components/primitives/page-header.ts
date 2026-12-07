import type { ActionReference } from "../../action";
import { defineComponent } from "../define";
import type { PageNode } from "../nodes";
import type { FieldReference } from "./collection";

export interface PageHeaderProps {
  title: string | FieldReference;
  description?: string | FieldReference;
  icon?: string | FieldReference;
  /** The page's artwork, as a data URL, shown large beside the title. */
  art?: string;
  /** The way back, such as to the list the record came from. */
  crumbs?: readonly { label: string; link: string }[];
  /** A line of `HeaderFact`s about the record, read from the page's context. */
  facts?: FieldReference;
  badge?: {
    label: string | FieldReference;
    tone?: "healthy" | "warning" | "unavailable" | "info" | FieldReference;
  };
  meta?: string | FieldReference;
  variant?: "default" | "detail";
  tags?: PageNode | readonly PageNode[];
  actions?: PageNode | readonly PageNode[];
}

/** One short thing a header says about its record. */
export interface HeaderFact {
  /**
   * `state` is a colored pill; `health` is a dot beside a component's name;
   * `owner` shows initials; `tag` is a chip.
   */
  kind: "state" | "health" | "text" | "owner" | "tag";
  label: string;
  /** A time shown after the label, in the reader's own settings. */
  at?: string;
  seconds?: boolean;
  tone?: string;
  icon?: string;
  /** A path inside the adapter, which makes the fact a link. */
  path?: string;
}

export interface PageHeaderNode {
  readonly kind: "page-header";
  readonly props: PageHeaderProps;
}

export type PageHeaderBadge = {
  label: string | FieldReference;
  tone?: "healthy" | "warning" | "unavailable" | "info" | FieldReference;
};

export type PageHeaderAction = {
  label: string;
  variant?: "primary" | "secondary" | "danger";
  action?: ActionReference;
  link?: string;
};

export const PageHeader = defineComponent<PageHeaderProps, PageHeaderNode>({
  id: "page-header",
  render: (props) => {
    if (!props.title) throw new Error("PageHeader requires a title");
    return { kind: "page-header", props: { ...props } };
  },
});
