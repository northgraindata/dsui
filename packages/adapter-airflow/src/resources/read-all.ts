/*
 * Airflow's lists cannot search every field or filter by every one, so a
 * short list is read whole and narrowed here.
 */
import type { Page } from "@northgraindata/dsui-adapter-sdk";

/** Fifty requests of a hundred. */
export const MOST_RECORDS = 5000;

export async function readAll<T>(
  fetchPage: (query: {
    limit: number;
    offset: number;
    search: string;
  }) => Promise<Page<T>>,
  most = MOST_RECORDS,
): Promise<{ items: T[]; total: number; note?: string }> {
  const items: T[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (items.length < Math.min(total, most)) {
    const next = await fetchPage({
      limit: Math.min(100, most - items.length),
      offset: items.length,
      search: "",
    });
    total = next.total;
    if (!next.items.length) break;
    items.push(...next.items);
  }
  return {
    items,
    total,
    // A list cut short must never look complete.
    ...(total > items.length
      ? {
          note: `Only the first ${items.length.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} are listed here.`,
        }
      : {}),
  };
}

export const slice = <T>(
  items: readonly T[],
  { limit, offset }: { limit: number; offset: number },
) => ({ items: items.slice(offset, offset + limit), total: items.length });

export const includes = (needle: string, ...values: string[]) =>
  !needle ||
  values.some((value) => value.toLowerCase().includes(needle.toLowerCase()));
