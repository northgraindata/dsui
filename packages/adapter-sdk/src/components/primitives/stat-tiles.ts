import { defineComponent } from "../define";

/** A compact strip of labeled values from the surrounding resource. */
export interface StatTilesProps {
  field: string;
}
export interface StatTile {
  label: string;
  value: string | number;
  since?: string;
  detail?: string;
  tone?: string;
}
export const StatTiles = defineComponent<StatTilesProps>({
  id: "stat-tiles",
  path: "./ui/stat-tiles",
});
