export interface ServerFilter {
  /** The resource input field that receives the choice. */
  param: string;
  /** Shown when nothing is chosen, such as "All states". */
  label: string;
  /**
   * Leave empty when the source returns this filter's choices in the page's
   * `choices`.
   */
  options: readonly { label: string; value: string; tone?: string }[];
  /**
   * Shows the options as segments, with the page's `counts` beside them. The
   * `label` is the first segment, which chooses nothing.
   */
  style?: "segments";
}

/**
 * Makes the source answer one page at a time. Its input must accept
 * `pageInput` and its result must be a `Page`.
 */
export interface ServerPagination {
  /** Adds a search box whose text is sent as `search`. */
  search?: string;
  filters?: readonly ServerFilter[];
  /**
   * Filters chosen when the list opens, by `param`, such as from the page's
   * query when a link asks for the failed runs.
   */
  initial?: Readonly<Record<string, string>>;
  /** Rows on each page; 25 when omitted, at most 100. */
  pageSize?: number;
}
