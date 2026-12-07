/*
 * List prices read from each vendor's own pricing page on 3 December 2026.
 * The example team is 25 people and 30 hosts; `basis` says what each amount buys.
 */
export const billLines = [
  {
    job: "Incident management",
    vendors: ["Datadog", "incident.io", "PagerDuty"],
    basis: "Datadog, 25 seats at $30",
    amount: 750,
  },
  {
    job: "Host monitoring",
    vendors: ["Datadog"],
    basis: "Datadog Pro, 30 hosts at $15",
    amount: 450,
  },
  {
    job: "Status page",
    vendors: ["Statuspage"],
    basis: "Statuspage Startup",
    amount: 99,
  },
  {
    job: "Data observability",
    vendors: ["Sifflet", "Monte Carlo"],
    basis: "No public list price",
    amount: undefined,
  },
] as const;

export const billPerYear =
  12 * billLines.reduce((sum, line) => sum + (line.amount ?? 0), 0);

export const dollars = (value: number) => `$${value.toLocaleString("en-US")}`;

/** What the example bill is made of, so a calculator can scale it. */
export const seatPrice = 30;
export const hostPrice = 15;
export const statusPagePrice = 99;
