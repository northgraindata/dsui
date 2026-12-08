/*
 * What a data team pays to do these jobs one tool each, by company size.
 * Checked on 8 December 2026. incident.io, PagerDuty and Statuspage publish their
 * prices. Metaplane, Elementary and Monte Carlo don't, so their amounts are
 * estimates from published rates and contract data; `basis` says which.
 */

export interface BillLine {
  readonly job: string;
  readonly vendor: string;
  readonly logo: string;
  readonly basis: string;
  /** Fixed monthly amount, or the price per person when `perPerson` is set. */
  readonly amount: number;
  readonly perPerson?: true;
  readonly estimate?: true;
  readonly plugin: "data-monitors" | "incidents" | "status-pages";
}

export interface BillSet {
  readonly id: "startup" | "scaleup" | "enterprise";
  readonly label: string;
  readonly size: string;
  /** Team size the examples show for this set. */
  readonly team: number;
  readonly lines: readonly BillLine[];
}

export const billSets: readonly BillSet[] = [
  {
    id: "startup",
    label: "Startup",
    size: "up to 15 people",
    team: 10,
    lines: [
      {
        job: "Data observability",
        vendor: "Metaplane",
        logo: "metaplane.png",
        basis: "Metaplane Pro, 100 tables at about $10",
        amount: 1000,
        estimate: true,
        plugin: "data-monitors",
      },
      {
        job: "Incident management",
        vendor: "incident.io",
        logo: "incidentio.png",
        basis: "incident.io Team with on-call",
        amount: 25,
        perPerson: true,
        plugin: "incidents",
      },
      {
        job: "Status page",
        vendor: "Statuspage",
        logo: "statuspage.svg",
        basis: "Statuspage Startup",
        amount: 99,
        plugin: "status-pages",
      },
    ],
  },
  {
    id: "scaleup",
    label: "Scale-up",
    size: "15 to 60 people",
    team: 30,
    lines: [
      {
        job: "Data observability",
        vendor: "Elementary",
        logo: "elementary.png",
        basis: "Elementary Cloud Essentials",
        amount: 1600,
        estimate: true,
        plugin: "data-monitors",
      },
      {
        job: "Incident management",
        vendor: "incident.io",
        logo: "incidentio.png",
        basis: "incident.io Pro with on-call",
        amount: 45,
        perPerson: true,
        plugin: "incidents",
      },
      {
        job: "Status page",
        vendor: "Statuspage",
        logo: "statuspage.svg",
        basis: "Statuspage Business, private pages",
        amount: 399,
        plugin: "status-pages",
      },
    ],
  },
  {
    id: "enterprise",
    label: "Enterprise",
    size: "60+ people",
    team: 100,
    lines: [
      {
        job: "Data observability",
        vendor: "Monte Carlo",
        logo: "montecarlo.png",
        basis: "Monte Carlo, median contract of $55,000 a year",
        amount: Math.round(55_000 / 12),
        estimate: true,
        plugin: "data-monitors",
      },
      {
        job: "Incident management",
        vendor: "PagerDuty",
        logo: "pagerduty.svg",
        basis: "PagerDuty Business",
        amount: 41,
        perPerson: true,
        plugin: "incidents",
      },
      {
        job: "Status page",
        vendor: "Statuspage",
        logo: "statuspage.svg",
        basis: "Statuspage Enterprise",
        amount: 1499,
        plugin: "status-pages",
      },
    ],
  },
];

/** What one line costs a month for a team of `people`. */
export const lineCost = (line: BillLine, people: number) =>
  line.perPerson ? line.amount * people : line.amount;

/** What a set costs a month for a team of `people`. */
export const setCost = (set: BillSet, people: number) =>
  set.lines.reduce((sum, line) => sum + lineCost(line, people), 0);

export const dollars = (value: number) => `$${value.toLocaleString("en-US")}`;

export const billNote =
  "incident.io, PagerDuty and Statuspage are list prices from their pricing pages. Metaplane, Elementary and Monte Carlo don't publish prices; their amounts are estimates from published rates and contract data, checked December 2026. Names and logos belong to their owners.";
