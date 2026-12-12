/*
 * Invented jobs, shaped like `INFORMATION_SCHEMA.JOBS`, which holds 180 days
 * of a region's jobs.
 */
import { seeded } from "../shared/format";
import { ago } from "../shared/time";
import { access, broken } from "./access";

export const PROJECT = "acme-analytics";
export const LOCATION = "US";
export const ME = "you@acme.com";

const GIB = 1024 ** 3;

export type Source = "Console" | "dbt" | "Looker" | "Scheduled" | "API";

export interface Job {
  id: string;
  sql: string;
  user: string;
  source: Source;
  status: "DONE" | "ERROR" | "RUNNING" | "PENDING";
  at: Date;
  ms: number;
  slotMs: number;
  processed: number;
  billed: number;
  cacheHit: boolean;
  rows: number;
  reservation: string;
  error?: { reason: string; message: string };
  /** Why it read more than it had to. */
  advice?: string;
  /** What BigQuery's performance insights say held it back. */
  insights?: string[];
}

interface Shape {
  sql: string;
  user: string;
  source: Source;
  gib: number;
  seconds: number;
  rows: number;
  runs: number;
  reservation: string;
  advice?: string;
}

const dbt = "dbt-runner@acme-analytics.iam.gserviceaccount.com";
const looker = "looker@acme-analytics.iam.gserviceaccount.com";
const scheduled = "scheduled@acme-analytics.iam.gserviceaccount.com";

const shapes: Shape[] = [
  {
    sql: "SELECT user_pseudo_id, event_name, COUNT(*) AS events\nFROM `acme-analytics.analytics.events`\nGROUP BY user_pseudo_id, event_name\nORDER BY events DESC\nLIMIT 1000",
    user: "marta@acme.com",
    source: "Console",
    gib: 1_840,
    seconds: 74,
    rows: 1_000,
    runs: 6,
    reservation: "adhoc",
    advice:
      "Reads every partition of events. A filter on event_date reads only the days you need.",
  },
  {
    sql: "SELECT campaign_id, SUM(cost_micros) / 1e6 AS spend\nFROM `acme-analytics.marketing.ads_stats`\nWHERE segments_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 30 DAY)\nGROUP BY campaign_id",
    user: looker,
    source: "Looker",
    gib: 38,
    seconds: 4.2,
    rows: 212,
    runs: 96,
    reservation: "bi",
  },
  {
    sql: "CREATE OR REPLACE TABLE `acme-analytics.marts.fct_orders` AS\nSELECT o.*, c.segment\nFROM `acme-analytics.staging.stg_orders` o\nJOIN `acme-analytics.marts.dim_customers` c USING (customer_id)",
    user: dbt,
    source: "dbt",
    gib: 214,
    seconds: 38,
    rows: 18_420_117,
    runs: 24,
    reservation: "pipelines",
  },
  {
    sql: "SELECT *\nFROM `acme-analytics.marts.fct_orders`\nWHERE order_id = 84120931",
    user: "jan@acme.com",
    source: "Console",
    gib: 21,
    seconds: 3.1,
    rows: 1,
    runs: 11,
    reservation: "adhoc",
    advice:
      "SELECT * reads every column. Name the columns you need to read fewer bytes.",
  },
  {
    sql: "MERGE `acme-analytics.marts.daily_revenue` t\nUSING (SELECT order_date AS day, SUM(total_price) AS revenue FROM `acme-analytics.marts.fct_orders` GROUP BY day) s\nON t.day = s.day\nWHEN MATCHED THEN UPDATE SET revenue = s.revenue\nWHEN NOT MATCHED THEN INSERT ROW",
    user: scheduled,
    source: "Scheduled",
    gib: 6.4,
    seconds: 9,
    rows: 31,
    runs: 24,
    reservation: "pipelines",
  },
  {
    sql: "SELECT country, COUNT(DISTINCT customer_id) AS customers\nFROM `acme-analytics.marts.dim_customers`\nGROUP BY country",
    user: ME,
    source: "Console",
    gib: 0.9,
    seconds: 1.4,
    rows: 42,
    runs: 5,
    reservation: "adhoc",
  },
];

const failures: [number, string, string][] = [
  [
    2,
    "invalidQuery",
    "Unrecognized name: totl_price; Did you mean total_price? at [2:12]",
  ],
  [
    0,
    "bytesBilledLimitExceeded",
    "Query exceeded limit for bytes billed: 1099511627776. 1975684956160 or higher required.",
  ],
  [3, "accessDenied", "Access Denied: Table acme-analytics:finance.payroll"],
];

function build(): Job[] {
  const next = seeded("bq-jobs");
  const list: Job[] = [];
  let minutes = 6;
  const pool = shapes.flatMap((shape) =>
    Array.from({ length: shape.runs }, () => shape),
  );
  for (let at = 0; at < pool.length; at++) {
    const shape = pool[Math.floor(next() * pool.length)] as Shape;
    const spread = 0.8 + next() * 0.5;
    const cached = shape.source === "Looker" && next() > 0.65;
    const processed = cached ? 0 : Math.round(shape.gib * GIB * spread);
    const ms = cached ? 220 : Math.round(shape.seconds * 1000 * spread);
    list.push({
      id: `bquxjob_${Math.floor(next() * 0xffffffff).toString(16)}_${at}`,
      sql: shape.sql,
      user: shape.user,
      source: shape.source,
      status: "DONE",
      at: ago(minutes),
      ms,
      slotMs: cached ? 0 : Math.round(ms * (4 + shape.gib / 12) * spread),
      processed,
      billed: processed ? Math.max(10 * 1024 ** 2, processed) : 0,
      cacheHit: cached,
      rows: shape.rows,
      reservation: shape.reservation,
      advice: cached ? undefined : shape.advice,
    });
    minutes += 4 + next() * 18;
  }
  if (broken)
    failures.forEach(([shape, reason, message], at) => {
      const base = shapes[shape] as Shape;
      list.splice(at * 4 + 2, 0, {
        ...(list[at * 4 + 2] as Job),
        id: `bquxjob_failed_${at}`,
        sql: base.sql,
        user: base.user,
        source: base.source,
        status: "ERROR",
        ms: 640,
        slotMs: 0,
        processed: 0,
        billed: 0,
        cacheHit: false,
        rows: 0,
        advice: undefined,
        error: { reason, message },
      });
    });
  const live = (
    shape: number,
    status: "RUNNING" | "PENDING",
    ms: number,
  ): Job => {
    const base = shapes[shape] as Shape;
    return {
      id: `bquxjob_live_${shape}`,
      sql: base.sql,
      user: base.user,
      source: base.source,
      status,
      at: ago(ms / 60_000),
      ms,
      slotMs: status === "RUNNING" ? ms * 180 : 0,
      processed: Math.round(base.gib * GIB),
      billed: 0,
      cacheHit: false,
      rows: 0,
      reservation: base.reservation,
    };
  };
  return [
    live(0, "RUNNING", 48_000),
    live(2, "RUNNING", 21_000),
    live(5, "PENDING", 6_000),
    ...list,
  ];
}

const every = build();
/** One recent run that took far longer than the same statement usually does. */
const slowed = broken
  ? every.find((job) => job.status === "DONE" && job.source === "dbt")
  : undefined;
if (slowed) {
  slowed.ms *= 5;
  slowed.slotMs *= 3;
  slowed.processed *= 2;
  slowed.billed = slowed.processed;
  slowed.insights = [
    "Waited 1m 40s for slots: other queries held the project's capacity",
    "Skew in the join stage: one worker received 14x the average rows",
  ];
}

/** Without `jobs.listAll` the person sees what they ran themselves. */
export const jobs =
  access === "own-jobs" ? every.filter((job) => job.user === ME) : every;
export const jobById = new Map(jobs.map((job) => [job.id, job]));

/** A person by name, a service account by the part before its project. */
export const shortUser = (user: string) =>
  user.endsWith(".iam.gserviceaccount.com")
    ? (user.split("@")[0] as string)
    : user;

export const days = Array.from({ length: 30 }, (_, at) => {
  const day = ago((29 - at) * 1440);
  const next = seeded(`bq-day-${at}`);
  const weekend = day.getDay() === 0 || day.getDay() === 6;
  const billed = Math.round((weekend ? 3 : 11) * (0.7 + next() * 0.8) * 1024);
  return {
    day,
    billed: billed * GIB,
    slotHours: Math.round(billed * 0.28 * (0.8 + next() * 0.4)),
  };
});

/** Slots in use, an hour at a time over the last day. */
export const slots = Array.from({ length: 24 }, (_, at) => {
  const next = seeded(`bq-slots-${at}`);
  const hour = ago((23 - at) * 60);
  const busy = hour.getHours() >= 2 && hour.getHours() <= 5 ? 2.2 : 1;
  return { hour, used: Math.round((140 + next() * 210) * busy) };
});

export const reservations = [
  {
    name: "pipelines",
    baseline: 300,
    max: 800,
    used: 512,
    jobs: "dbt, scheduled queries",
  },
  { name: "bi", baseline: 100, max: 300, used: 96, jobs: "Looker" },
  { name: "adhoc", baseline: 0, max: 200, used: 188, jobs: "Everything else" },
];
