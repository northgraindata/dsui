import type { DataSource } from "../../resource";
import { defineComponent } from "../define";

export interface SummaryItem {
  key: string;
  title: string;
  mono?: boolean;
  pill?: { label: string; tone: string };
  /** A person, shown by the first letters of their name. */
  initials?: string;
  detail?: string;
  /** A time said before the detail, after `atLabel`. */
  at?: string;
  atLabel?: string;
  /** A time at the end of the row. */
  endAt?: string;
  /** A live-ticking duration at the end of the row. */
  since?: string;
  /** Draws the item as a bar of how much is taken. */
  meter?: { value: number; max: number };
  /** A value and relative bar at the end of a navigable row. */
  figure?: { text: string; share: number };
  path?: string;
}

export interface SummaryData {
  /** Shown after the title, such as how many are running. */
  count?: number;
  empty: string;
  items: readonly SummaryItem[];
}

export interface SummaryListProps {
  title: string;
  source: DataSource;
  /** Where the whole list is. */
  link?: { label: string; path: string };
}

export interface SummaryListNode {
  readonly kind: "summary-list";
  readonly props: SummaryListProps;
}

/** The first few of something on an overview, with the way to the rest. */
export const SummaryList = defineComponent<SummaryListProps>({
  id: "summary-list",
  path: "./ui/summary-list",
});
