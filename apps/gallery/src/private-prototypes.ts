/*
 * Prototypes that may not live in this public repository. Point
 * `DSUI_GALLERY_PRIVATE` at a folder whose `index.ts` exports the same names,
 * and the gallery loads it in place of this empty list.
 */
import type { Redesigned } from "./shell/redesigns";

export interface PrivateSwitch {
  /** The pages the choice applies to. */
  prefix: string;
  label: string;
  storageKey: string;
  options: [string, string][];
}

export const redesigns: Redesigned[] = [];
export const switches: PrivateSwitch[] = [];
/** The "old / new design" link of each plugin, by its id. */
export const links: Record<string, string> = {};
