/*
 * The rows behind the sample dashboard, so that its filters really change what
 * the widgets show.
 */
import { isoDay, NOW } from "../shared/time";

export const channels = ["web", "store", "partner"];
export const countries = ["CZ", "DE", "PL", "SE"];

export interface Order {
  day: string;
  channel: string;
  country: string;
  amount: number;
}

const dayBefore = (days: number) =>
  isoDay(new Date(NOW.getTime() - days * 86_400_000));

export const lastDay = dayBefore(0);
export const firstDay = dayBefore(57);

export const orders: Order[] = Array.from({ length: 2400 }, (_, index) => {
  const age = (index * 13) % 58;
  const channel = (index * 7) % 5;
  return {
    day: dayBefore(age),
    channel: channels[channel > 2 ? 0 : channel] ?? "web",
    country: countries[(index * 11 + (index % 3)) % countries.length] ?? "PL",
    // Newer days sell a little more, so the trend has a shape.
    amount: 20 + ((index * 37) % 180) + (57 - age) + ((index * 3) % 41),
  };
});

export interface Filters {
  country: string;
  channels: string[];
  from: string;
  to: string;
  note: string;
}

export const defaultFilters: Filters = {
  country: "",
  channels: [...channels],
  from: firstDay,
  to: lastDay,
  note: "",
};

export const filtered = (filters: Filters) =>
  orders.filter(
    (order) =>
      (!filters.country || order.country === filters.country) &&
      filters.channels.includes(order.channel) &&
      order.day >= filters.from &&
      order.day <= filters.to,
  );

export const sum = (rows: readonly Order[]) =>
  rows.reduce((total, row) => total + row.amount, 0);

/** Totals by one key, in the key's own order. */
export function totals(rows: readonly Order[], key: (row: Order) => string) {
  const out = new Map<string, number>();
  for (const row of rows)
    out.set(key(row), (out.get(key(row)) ?? 0) + row.amount);
  return [...out].sort(([a], [b]) => a.localeCompare(b));
}

export function quartiles(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (share: number) =>
    sorted[Math.round(share * (sorted.length - 1))] ?? 0;
  return { min: at(0), q1: at(0.25), q2: at(0.5), q3: at(0.75), max: at(1) };
}
