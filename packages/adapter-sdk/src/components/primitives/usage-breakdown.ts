import type { DataSource } from "../../resource";
import { defineComponent } from "../define";

export interface UsageBreakdownData {
  title: string;
  used: number;
  limit: number;
  usedLabel: string;
  limitLabel: string;
  items: readonly { label: string; value: number; valueLabel: string }[];
}
export interface UsageBreakdownProps {
  source: DataSource;
}
export const UsageBreakdown = defineComponent<UsageBreakdownProps>({
  id: "usage-breakdown",
  path: "./ui/usage-breakdown",
});
