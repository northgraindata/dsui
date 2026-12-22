import {
  defineResource,
  type Page,
  pageInput,
  poll,
  type WorkbenchSchema,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { Project } from "./client.js";
import type { KeewanoContext } from "./context.js";
import { grid, kpiRows, MAX_TEXT, type Row, retentionRows } from "./results.js";

export const VARIANTS: Record<string, string> = {
  sql: "SQL",
  lua: "Lua",
  kpi: "KPI",
  retention: "Retention",
  engagement: "Engagement",
  economy: "Economy",
  progression: "Progression",
  data_table: "Data table",
};

const DAY = 86_400;

/** A demo project's data ends in the past, so windows end with its data. */
export function windowEnd(project: Project, now = Date.now()): number {
  const end = project.is_demo
    ? Date.parse(project.data_window?.end ?? "")
    : Number.NaN;
  return Math.floor((Number.isNaN(end) ? now : end) / 1000);
}

const variantName = (variant: string) => VARIANTS[variant] ?? variant;

function paged<T>(
  items: readonly T[],
  { limit, offset }: { limit: number; offset: number },
): Page<T> {
  return { items: items.slice(offset, offset + limit), total: items.length };
}

export const overview = defineResource({
  id: "overview",
  description:
    "The project: name, type, time zone and counts of event types and saved reports.",
  query: async (_: undefined, ctx: KeewanoContext) => {
    const [project, events, reports] = await Promise.all([
      ctx.client.project(),
      ctx.client.eventTypes(),
      ctx.client.savedReports(),
    ]);
    const { data_window: window } = project;
    return {
      name: project.name,
      type: project.project_type ?? "",
      timezone: project.timezone ?? "",
      data: window ? `${window.start} to ${window.end}` : "",
      event_types: events.length,
      saved_reports: reports.length,
    };
  },
  refresh: poll("60s"),
});

/*
 * A column holds its event's last value forward, so only count(column) counts
 * occurrences; count(*) would take in every later event too.
 */
function countSql(event: string): string {
  const column = `"${event.replaceAll('"', '""')}"`;
  return `SELECT count(${column}) AS events, count(DISTINCT user_id) AS users\nFROM events\nWHERE ${column} IS NOT NULL`;
}

export const eventTypesPage = defineResource({
  id: "event-types-page",
  description: "The project's event types with their data types, searchable.",
  input: pageInput.extend({ type: z.string().default("") }),
  query: async ({ search, type, ...page }, ctx: KeewanoContext) => {
    const events = await ctx.client.eventTypes();
    const needle = search.trim().toLowerCase();
    const rows = events
      .filter(
        (event) =>
          event.name.toLowerCase().includes(needle) &&
          (!type || event.data_type === type),
      )
      .map((event) => ({
        name: event.name,
        type: event.data_type,
        category: event.category ?? "",
        description: event.description ?? "",
        sql: countSql(event.name),
      }));
    return {
      ...paged(rows, page),
      choices: {
        type: [...new Set(events.map((event) => event.data_type))].sort(),
      },
    };
  },
});

export const reportsPage = defineResource({
  id: "reports-page",
  description: "Reports saved in Keewano.",
  input: pageInput.extend({ variant: z.string().default("") }),
  query: async ({ search, variant, ...page }, ctx: KeewanoContext) => {
    const needle = search.trim().toLowerCase();
    const reports = await ctx.client.savedReports();
    return paged(
      reports
        .filter(
          (report) =>
            report.name.toLowerCase().includes(needle) &&
            (!variant || report.variant === variant),
        )
        .map((report) => ({
          id: report.id,
          name: report.name,
          kind: variantName(report.variant),
        })),
      page,
    );
  },
});

const reportInput = z.object({ id: z.string().min(1) });

export const reportDetails = defineResource({
  id: "report-details",
  description: "One saved report's name, kind and description.",
  input: reportInput,
  query: async ({ id }, ctx: KeewanoContext) => {
    const report = await ctx.client.savedReport(id);
    return {
      name: report.name,
      kind: variantName(report.variant),
      description: report.description ?? "",
    };
  },
});

export const reportRows = defineResource({
  id: "report-rows",
  description: "Runs a saved report and returns its rows.",
  // No `days` means the window saved with the report.
  input: reportInput.extend({ days: z.number().int().min(0).default(0) }),
  query: async ({ id, days }, ctx: KeewanoContext): Promise<Row[]> => {
    let window = {};
    // A SQL report runs as written and takes no window.
    if (days && (await ctx.client.savedReport(id)).variant !== "sql") {
      const to = windowEnd(await ctx.client.project());
      window = { from: to - days * DAY, to };
    }
    const { report } = await ctx.client.runReport(id, window);
    return grid(report).rows;
  },
});

export const kpi = defineResource({
  id: "kpi",
  description:
    "The standard daily, weekly or monthly KPI series, to see what moved and when.",
  input: z.object({
    period: z.enum(["daily", "weekly", "monthly"]).default("daily"),
  }),
  query: async ({ period }, ctx: KeewanoContext): Promise<Row[]> => {
    const project = await ctx.client.project();
    const to = windowEnd(project);
    const span = { daily: 30, weekly: 84, monthly: 365 }[period];
    const { report } = await ctx.client.kpi({
      kpi_type: period,
      range_from: to - span * DAY,
      range_to: to,
      global_filters: [],
      // Monday.
      ...(period === "weekly" ? { week_starts_on: 1 } : {}),
    });
    return kpiRows(report);
  },
});

export const retention = defineResource({
  id: "retention",
  description:
    "How many users of each registration day came back, over 30 days.",
  query: async (_: undefined, ctx: KeewanoContext): Promise<Row[]> => {
    const to = windowEnd(await ctx.client.project());
    const { report } = await ctx.client.retention({
      days: 30,
      // The report needs a filter: users who installed in those days.
      global_filters: [{ operation: 15, value: { from: to - 30 * DAY, to } }],
    });
    return retentionRows(report);
  },
});

const queryText = z.string().trim().min(1).max(MAX_TEXT);

/*
 * The same queries as the editors' actions, as reads: Keewano's engine cannot
 * write, and an agent that may not run actions can still ask its own questions.
 */
export const sqlQuery = defineResource({
  id: "sql-query",
  description:
    'Runs SQL over every user\'s events. Read query-guide with query "sql-query" first: columns hold their last value forward.',
  input: z.object({
    sql: queryText.describe(
      'SELECT over the single table "events", one row per event; event types are columns, quoted by name (see workbench-schema). A column holds its last value forward, so count occurrences with count("Name"), never count(*) with IS NOT NULL.',
    ),
  }),
  query: async ({ sql }, ctx: KeewanoContext): Promise<Row[]> =>
    grid((await ctx.client.sql(sql)).report).rows,
});

export const luaQuery = defineResource({
  id: "lua-query",
  description:
    'Walks each user\'s events in order, for what SQL cannot ask, such as what happened before an error. Read query-guide with query "lua-query" first.',
  input: z.object({
    script: queryText.describe(
      "Keewano Lua script, run over each user's events in order.",
    ),
  }),
  query: async ({ script }, ctx: KeewanoContext): Promise<Row[]> =>
    grid((await ctx.client.lua(script)).report).rows,
});

/** The columns every project has, whatever it records. */
const BUILT_IN = [
  { name: "user_id", type: "text" },
  { name: "event_datetime", type: "timestamp" },
  { name: "user_registration_time", type: "timestamp" },
  { name: "user_last_activity_time", type: "timestamp" },
];

export const workbenchSchema = defineResource({
  id: "workbench-schema",
  description:
    "Every column of the events table, one per event type. Read it before writing SQL.",
  query: async (
    _: undefined,
    ctx: KeewanoContext,
  ): Promise<WorkbenchSchema> => {
    const events = await ctx.client.eventTypes();
    return {
      relations: [
        {
          schema: "project",
          name: "events",
          kind: "table",
          qualified: "events",
          columns: [
            ...BUILT_IN,
            ...events.map((event) => ({
              name: event.name,
              type: event.data_type,
              comment: event.description,
            })),
          ],
        },
      ],
    };
  },
});
