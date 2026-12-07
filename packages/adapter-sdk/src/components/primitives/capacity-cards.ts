import type { DataSource } from "../../resource";
import { defineComponent } from "../define";
import type { TableRowAction } from "./table";

/** One limited thing and how much of it is taken. */
export interface CapacityCard {
  name: string;
  description?: string;
  slots: number;
  running: number;
  waiting: number;
}

export interface CapacityCardsData {
  items: readonly CapacityCard[];
  /** Said above the cards, such as that only some of them are listed. */
  note?: string;
}

export interface CapacityCardsProps {
  source: DataSource;
  /** Singular noun for a card, such as `"pool"`. */
  noun?: string;
  /** Kept in each card's menu; their input is read from the card. */
  actions?: readonly TableRowAction[];
}

export interface CapacityCardsNode {
  readonly kind: "capacity-cards";
  readonly props: CapacityCardsProps;
}

/**
 * Cards for things with a fixed number of slots, such as pools: a mark for
 * each slot, how many run and how many wait.
 */
export const CapacityCards = defineComponent<CapacityCardsProps>({
  id: "capacity-cards",
  path: "./ui/capacity-cards",
});
