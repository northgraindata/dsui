/*
 * dbt's selection syntax over a project's resources. The server counts with it
 * and the catalog filters with it in the browser, so both agree.
 */
import { createSelector, type Selectable } from "../select.js";

export interface SelectableResource extends Selectable {
  type: string;
  tags: readonly string[];
  path: string;
}

export const resourceSelector = <T extends SelectableResource>(
  resources: readonly T[],
) =>
  createSelector(resources, {
    tag: (item, value) => item.tags.some((tag) => tag.toLowerCase() === value),
    source: (item, value) =>
      item.type === "source" &&
      (item.name.toLowerCase() === value ||
        item.name.toLowerCase().startsWith(`${value}.`)),
    path: (item, value) => item.path.toLowerCase().startsWith(value),
    resource_type: (item, value) => item.type === value,
    config: () => false,
  });
