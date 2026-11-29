import type { DataSource } from "../../resource";
import { defineComponent } from "../define";
import type { TableRowAction } from "./table";

export interface FailureCard {
  id: string;
  title: string;
  /** How many times in a row it has failed. */
  streak: number;
  /** The line that explains most. */
  cause: string;
  /** Where it failed. */
  detail: string;
  /** When it failed, shown in the reader's own settings. */
  at?: string;
  path: string;
  /** Opened under the card. */
  log: readonly string[];
  /** Recent runs, oldest first. */
  history: readonly {
    label: string;
    tone: string;
    startedAt: string;
    durationMs: number | null;
  }[];
  /** What the card's action reads its input from. */
  record: Record<string, string>;
}

export interface FailureCardsData {
  title: string;
  /** All that are failing, of which `items` are the first. */
  total: number;
  items: readonly FailureCard[];
  all?: { label: string; path: string };
  /** Shown in place of the card when nothing is wrong. */
  calm: {
    title: string;
    text: string;
    action?: { label: string; path: string };
  };
}

export interface FailureCardsProps {
  source: DataSource;
  /** Offered on each card, such as Retry. */
  action?: TableRowAction;
}

export interface FailureCardsNode {
  readonly kind: "failure-cards";
  readonly props: FailureCardsProps;
}

/**
 * What an overview opens with: one card of what is failing, none of it open,
 * or a calm card when nothing is.
 */
export const FailureCards = defineComponent<FailureCardsProps>({
  id: "failure-cards",
  path: "./ui/failure-cards",
});
