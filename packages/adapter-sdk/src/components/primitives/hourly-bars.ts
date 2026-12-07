import type { DataSource } from "../../resource";
import { defineComponent } from "../define";

export interface HourlyBarsData {
  /** One entry for each hour, oldest first. */
  hours: readonly { at: string; succeeded: number; failed: number }[];
  /** Said under the chart, such as that not everything is counted. */
  note?: string;
}

export interface HourlyBarsProps {
  title: string;
  source: DataSource;
}

export interface HourlyBarsNode {
  readonly kind: "hourly-bars";
  readonly props: HourlyBarsProps;
}

/** Successes and failures for each recent hour, stacked. */
export const HourlyBars = defineComponent<HourlyBarsProps>({
  id: "hourly-bars",
  path: "./ui/hourly-bars",
});
