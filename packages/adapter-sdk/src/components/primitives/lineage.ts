import type { DataSource } from "../../resource";
import { defineComponent } from "../define";

export interface LineageNode {
  name: string;
  detail: string;
  /** The tone of the dot before the detail. */
  tone?: string;
  path: string;
}

export interface LineageSide {
  /** Said when nothing is on this side. */
  empty: string;
  items: readonly LineageNode[];
  /** Said under the nodes when only some are drawn. */
  more?: string;
}

export interface LineageData {
  subject: { name: string; detail: string; icon?: string };
  upstream: LineageSide;
  downstream: LineageSide;
}

export interface LineageProps {
  title: string;
  source: DataSource;
  /** An image shown on each node, as a data URL. */
  art?: string;
}

export interface LineageNodeSpec {
  readonly kind: "lineage";
  readonly props: LineageProps;
}

/** What makes one thing, the thing itself, and what waits for it. */
export const Lineage = defineComponent<LineageProps>({
  id: "lineage",
  path: "./ui/lineage",
});
