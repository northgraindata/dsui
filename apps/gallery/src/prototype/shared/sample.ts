/* Invented rows for a column list, so previews and results look like data. */

import { seeded } from "../shared/format";
import { ago } from "../shared/time";

const words: Record<string, string[]> = {
  status: ["shipped", "paid", "pending", "refunded", "cancelled"],
  event: ["page_view", "add_to_cart", "checkout", "signup", "search"],
  country: ["PL", "DE", "SE", "CZ", "US", "GB"],
  device: ["desktop", "mobile", "tablet"],
  service: ["checkout", "search", "auth", "billing-api", "edge"],
  event_name: ["page_view", "add_to_cart", "purchase", "session_start"],
  "event_params.key": ["page_location", "ga_session_id", "value"],
  "event_params.value.string_value": ["/pricing", "/checkout", "/docs"],
  "device.category": ["desktop", "mobile", "tablet"],
  "device.operating_system": ["iOS", "Android", "Windows", "Macintosh"],
  "geo.country": ["Poland", "Germany", "Sweden", "United States"],
  segment: ["enterprise", "business", "team", "free"],
  level: ["INFO", "INFO", "INFO", "WARN", "ERROR"],
  plan: ["free", "team", "business", "enterprise"],
  currency: ["EUR", "USD", "PLN", "SEK"],
};
const paths = ["/", "/pricing", "/docs/start", "/checkout", "/search?q=shoes"];

const hex = (next: () => number, length: number) =>
  Array.from({ length }, () => Math.floor(next() * 16).toString(16)).join("");

export function cell(name: string, type: string, row: number): string {
  const next = seeded(`${name}:${row}`);
  // A record holds other columns, which are listed on their own.
  if (type === "RECORD") return "{…}";
  const list = words[name];
  if (list) return list[Math.floor(next() * list.length)] ?? "";
  if (/DateTime|Timestamp/i.test(type))
    return ago(row * 0.7 + next())
      .toISOString()
      .replace("T", " ")
      .slice(0, type.includes("64") ? 23 : 19);
  if (/^Date/i.test(type))
    return ago(row * 1440)
      .toISOString()
      .slice(0, 10);
  if (/UUID/i.test(type))
    return `${hex(next, 8)}-${hex(next, 4)}-4${hex(next, 3)}-9${hex(next, 3)}-${hex(next, 12)}`;
  if (/Decimal|Numeric|Float|Double/i.test(type))
    return (next() * 900).toFixed(2);
  if (/AggregateFunction/.test(type)) return "(aggregate state)";
  if (/Map/.test(type))
    return `{'duration_ms':'${Math.floor(next() * 900)}','status':'200'}`;
  if (/Int(?!erval)/i.test(type))
    return String(Math.floor(next() * 90_000) + 100);
  if (name === "url") return paths[Math.floor(next() * paths.length)] ?? "/";
  if (name === "properties")
    return `{"plan":"team","ab":"${next() > 0.5 ? "a" : "b"}"}`;
  if (name === "message") return "request completed";
  if (name === "trace_id")
    return Math.floor(next() * 0xffffffffffff)
      .toString(16)
      .padStart(16, "0");
  return `${name}_${row + 1}`;
}

export const sampleRows = (
  columns: readonly { name: string; type: string }[],
  rows: number,
) =>
  Array.from({ length: rows }, (_, row) =>
    columns.map((column) => cell(column.name, column.type, row)),
  );
