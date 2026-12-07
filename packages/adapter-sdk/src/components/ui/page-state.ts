import type { PageChoice } from "../../resource/paging";

/** The pure parts of a paged view, kept apart so they can be tested alone. */
export interface PageState {
  offset: number;
  size: number;
  search: string;
  filters: Readonly<Record<string, string>>;
}

export function initialPageState(
  size = 25,
  filters: Readonly<Record<string, string>> = {},
): PageState {
  return { offset: 0, size, search: "", filters };
}

/** The resource input for a state. Empty filters are left to their defaults. */
export function pageRequest(
  input: unknown,
  state: PageState,
): Record<string, unknown> {
  const chosen = Object.fromEntries(
    Object.entries(state.filters).filter(([, value]) => value !== ""),
  );
  return {
    ...(typeof input === "object" && input !== null ? input : {}),
    ...chosen,
    limit: state.size,
    offset: state.offset,
    search: state.search.trim(),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isStep = (value: unknown): value is { label: string; link?: string } =>
  isRecord(value) && typeof value.label === "string";

/** What a source says about its filters, besides the page itself. */
export interface PageFacts {
  counts?: Record<string, Record<string, number>>;
  choices?: Record<string, readonly PageChoice[]>;
  supports?: readonly string[];
  notice?: string;
  note?: string;
  trail?: readonly { label: string; link?: string }[];
}

export function readPage(
  value: unknown,
):
  | ({ items: Record<string, unknown>[]; total: number } & PageFacts)
  | undefined {
  if (!isRecord(value)) return undefined;
  const { items, total, counts, choices, supports, notice, note, trail } =
    value;
  if (!Array.isArray(items) || typeof total !== "number") return undefined;
  return {
    items: items.filter(isRecord),
    total,
    ...(isRecord(counts) ? { counts: counts as PageFacts["counts"] } : {}),
    ...(isRecord(choices) ? { choices: choices as PageFacts["choices"] } : {}),
    ...(Array.isArray(supports) ? { supports: supports.map(String) } : {}),
    ...(typeof notice === "string" ? { notice } : {}),
    ...(typeof note === "string" ? { note } : {}),
    ...(Array.isArray(trail) ? { trail: trail.filter(isStep) } : {}),
  };
}

/** "26–50 of 1,284"; the last page ends at the total. */
export function pageSummary(offset: number, shown: number, total: number) {
  if (!shown) return "0 results";
  const format = (value: number) => value.toLocaleString("en-US");
  return `${format(offset + 1)}–${format(offset + shown)} of ${format(total)}`;
}

/** Where the last page starts, for when records disappear under the reader. */
export function lastOffset(total: number, size: number) {
  return Math.max(0, Math.floor((total - 1) / size) * size);
}
