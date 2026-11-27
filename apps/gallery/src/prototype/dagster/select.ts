/*
 * A part of Dagster's asset selection syntax: names, `group:`, `kind:`,
 * `owner:`, `code_location:` and `key:`, with `+` for upstream and downstream.
 */
import { createSelector } from "../shared/graph/select";
import { type AssetDef, assets } from "./graph";

export const { select: selectAssets } = createSelector<AssetDef>(assets, {
  group: (asset, value) => asset.group === value,
  kind: (asset, value) => asset.kinds.includes(value),
  owner: (asset, value) => asset.owner === value,
  code_location: (asset, value) => asset.location === value,
  key: (asset, value) => asset.key === value || asset.name === value,
});
