import { z } from "zod";

/**
 * What the browser sends to a resource behind a paged `List` or `Table`.
 * Extend it with one field for each filter the component declares.
 */
export const pageInput = z.object({
  limit: z.number().int().min(1).max(100).default(25),
  offset: z.number().int().min(0).default(0),
  search: z.string().max(200).default(""),
});

export type PageQuery = z.output<typeof pageInput>;

/** A value, or a value with its name and the mark of what it stands for. */
export type PageChoice =
  | string
  | { value: string; label: string; image?: string; tone?: string };

/** What such a resource returns: one page, and how many records match. */
export interface Page<T> {
  items: T[];
  total: number;
  /**
   * How many records each choice of a filter would show, by the filter's
   * `param` and then the choice's value; `""` counts "no choice".
   */
  counts?: Record<string, Record<string, number>>;
  /** The choices of a filter only the source knows, such as its tags. */
  choices?: Record<string, readonly PageChoice[]>;
  /**
   * The filters and `sort` this source can apply. The view hides the others.
   * It shows all of them when this is omitted.
   */
  supports?: readonly string[];
  /** Where the records are, such as a folder's path, said above them. */
  trail?: readonly { label: string; link?: string }[];
  /** Said above the records, such as how far a filter looked. */
  note?: string;
  /** Said in place of the records when the source cannot list them. */
  notice?: string;
}
