/*
 * The project's folders arranged by how data moves between them. Nothing is
 * assumed from their names: the order comes from the models' dependencies. When
 * folders depend on each other both ways there is no one direction to draw, and
 * `ordered` is false.
 */
export interface FolderNode {
  key: string;
  /** The first folder under the models directory, "" for files in it. */
  folder: string;
  deps: readonly string[];
}

export interface Layers {
  ordered: boolean;
  /** Folders by step. Folders in one step do not depend on each other. */
  steps: string[][];
}

export function layersOf(models: readonly FolderNode[]): Layers {
  const folderOf = new Map(models.map((model) => [model.key, model.folder]));
  const parents = new Map<string, Set<string>>(
    models.map((model) => [model.folder, new Set()]),
  );
  for (const model of models)
    for (const dep of model.deps) {
      const from = folderOf.get(dep);
      if (from !== undefined && from !== model.folder)
        parents.get(model.folder)?.add(from);
    }
  const step = new Map<string, number>();
  const visiting = new Set<string>();
  let looped = false;
  const rank = (folder: string): number => {
    const known = step.get(folder);
    if (known !== undefined) return known;
    if (visiting.has(folder)) {
      looped = true;
      return 0;
    }
    visiting.add(folder);
    let value = 0;
    for (const parent of parents.get(folder) ?? [])
      value = Math.max(value, rank(parent) + 1);
    visiting.delete(folder);
    step.set(folder, value);
    return value;
  };
  const folders = [...parents.keys()];
  for (const folder of folders) rank(folder);
  if (looped) return { ordered: false, steps: [folders.sort()] };
  const steps: string[][] = [];
  for (const folder of folders) {
    const at = step.get(folder) ?? 0;
    steps[at] ??= [];
    steps[at].push(folder);
  }
  return { ordered: true, steps: steps.filter(Boolean) };
}
