/** Shapes shared by the server and the browser component. */
import { z } from "zod";

export const SCHEDULE_MINUTES = [0, 15, 60, 360, 1440] as const;

export const outputCommands = {
  map: "dex explore map",
  verify: "dex maintain verify",
  drift: "dex maintain check",
  inventory: "dex explore inventory",
  diagram: "dex explore diagram",
  semantic: "dex explore semantic list",
  plans: "dex transform plans",
  coverage: "dex maintain coverage",
  incidents: "dex maintain incidents",
} as const;

export const outputCommandSchema = z.enum([
  "map",
  "verify",
  "drift",
  "inventory",
  "diagram",
  "semantic",
  "plans",
  "coverage",
  "incidents",
]);
export const runCommandsSchema = z
  .array(outputCommandSchema)
  .min(1)
  .max(outputCommandSchema.options.length)
  .refine(
    (commands) => new Set(commands).size === commands.length,
    "Commands must be unique",
  );

export const runStatusSchema = z.enum([
  "queued",
  "running",
  /** Every required check ran and found nothing above low severity. */
  "valid",
  "partial",
  "issues",
  /** A required check did not finish, so the project cannot be called valid. */
  "incomplete",
]);

export const stepSchema = z.object({
  id: z.enum(["map", "verify", "drift", "data"]),
  label: z.string(),
  state: z.enum([
    "pending",
    "running",
    "ok",
    "skipped",
    "needs-confirmation",
    "failed",
  ]),
  message: z.string(),
});

export const findingSchema = z.object({
  source: z.enum(["verify", "drift"]),
  axis: z.string(),
  code: z.string(),
  identifier: z.string().nullable(),
  column: z.string().nullable(),
  severity: z.string(),
  detail: z.string(),
});

export const runSummarySchema = z.object({
  id: z.string(),
  projectId: z.string(),
  trigger: z.enum(["manual", "scheduled"]),
  status: runStatusSchema,
  message: z.string(),
  createdAt: z.string(),
  scheduleId: z.string().nullable().optional(),
  scheduledFor: z.string().nullable().optional(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  /** All findings, including low severity. */
  findingCount: z.number(),
  /** Findings above low severity. */
  problemCount: z.number(),
  driftChecked: z.boolean(),
});

export const outputSummarySchema = z.object({
  command: outputCommandSchema,
  status: z.string(),
  state: z.enum(["available", "too-large", "unavailable"]),
  message: z.string(),
});
export const runOutputSchema = outputSummarySchema.extend({
  json: z.string().nullable(),
});
export type OutputCommand = z.infer<typeof outputCommandSchema>;
export type ScheduleRule = z.infer<typeof scheduleRuleSchema>;
export type ScheduleRuleInput = z.infer<typeof scheduleRuleInputSchema>;

export const runDetailSchema = runSummarySchema.extend({
  steps: z.array(stepSchema),
  findings: z.array(findingSchema),
  /** What Dex said it could not check. */
  notChecked: z.array(z.string()),
  capturesOutput: z.boolean().optional(),
  outputs: z.array(outputSummarySchema).optional(),
  commands: runCommandsSchema.optional(),
});

export const scheduleSchema = z.object({
  intervalMinutes: z.number(),
  nextRunAt: z.string().nullable(),
});

export const scheduleRuleInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("interval"),
    intervalMinutes: z.number().int().min(1).max(1440),
  }),
  z.object({
    kind: z.literal("daily"),
    time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  }),
]);

export const scheduleRuleSchema = z.object({
  id: z.string(),
  rule: scheduleRuleInputSchema,
  commands: runCommandsSchema.optional(),
  enabled: z.boolean(),
  nextRunAt: z.string().nullable(),
});

export const schedulesSchema = z.object({
  timeZone: z.string(),
  rules: z.array(scheduleRuleSchema),
});

export const detectedServiceSchema = z.object({
  serviceId: z.string(),
  name: z.string(),
  iconUrl: z.string().nullable(),
  method: z.enum(["local", "cloud", "push", "unknown"]),
  /** Set when Dex can use this connection. */
  usable: z.boolean(),
  reason: z.string().nullable(),
  /** The id of the project already following this service. */
  linkedProjectId: z.string().nullable(),
});
export type DetectedService = z.output<typeof detectedServiceSchema>;

export const projectOverviewSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Added in the UI, so it can be removed there. */
  removable: z.boolean().default(false),
  /** The connected dbt service this project follows, when it does. */
  serviceName: z.string().nullable().default(null),
  serviceIcon: z.string().nullable().default(null),
  /** Why Dex cannot run, such as a dbt connection that is no longer local. */
  unavailable: z.string().nullable().default(null),
  /** The connector the project's Dex configuration names. */
  connector: z.string().nullable().default(null),
  lastRun: runSummarySchema.nullable(),
  lastResult: z
    .object({
      run: runSummarySchema,
      problem: findingSchema.nullable(),
      failedStep: stepSchema.nullable(),
    })
    .nullable()
    .optional(),
  schedule: scheduleSchema,
  nextRunAt: z.string().nullable().optional(),
});

export type RunStatus = z.output<typeof runStatusSchema>;
export type RunStep = z.output<typeof stepSchema>;
export type Finding = z.output<typeof findingSchema>;
export type RunSummary = z.output<typeof runSummarySchema>;
export type RunDetail = z.output<typeof runDetailSchema>;
export type Schedule = z.output<typeof scheduleSchema>;
export type ProjectOverview = z.output<typeof projectOverviewSchema>;

export const tableDetailSchema = z.object({
  identifier: z.string(),
  objectType: z.string().nullable(),
  rowCount: z.number().nullable(),
  grain: z.array(z.string()),
  columns: z.array(
    z.object({
      name: z.string(),
      dataType: z.string().nullable(),
      role: z.string().nullable(),
    }),
  ),
  hiddenColumns: z.number(),
  piiColumns: z.number(),
  notes: z.array(z.string()),
  profiledAt: z.string().nullable(),
  runId: z.string(),
});

export const driftAxesSchema = z.object({
  checked: z.boolean(),
  axes: z.array(
    z.object({
      axis: z.enum(["schema", "volume", "grain", "semantic"]),
      count: z.number(),
      first: z
        .object({
          identifier: z.string().nullable(),
          column: z.string().nullable(),
          detail: z.string(),
        })
        .nullable(),
    }),
  ),
});

export const incidentSchema = z.object({
  id: z.string(),
  openedAt: z.string(),
  closedAt: z.string().nullable(),
  checks: z.number(),
  problems: z.number(),
  summary: z.string(),
});

export const spendSchema = z.array(
  z.object({
    command: z.string(),
    settlements: z.number(),
    billedBytes: z.number(),
    billedSeconds: z.number(),
  }),
);

export type TableDetail = z.output<typeof tableDetailSchema>;
export type DriftAxes = z.output<typeof driftAxesSchema>;
export type Incident = z.output<typeof incidentSchema>;
export type SpendRow = z.output<(typeof spendSchema)["element"]>;

const ratioSchema = z.object({
  numerator: z.number(),
  denominator: z.number(),
});

export const coverageSchema = z.object({
  lastRun: z.string().nullable(),
  models: ratioSchema,
  columns: ratioSchema,
  sources: ratioSchema,
  tests: z.object({
    pass: z.number(),
    fail: z.number(),
    other: z.number(),
  }),
  items: z.array(
    z.object({
      name: z.string(),
      kind: z.string(),
      tested: z.boolean(),
      tests: z.number(),
      failing: z.number(),
      unassertedColumns: z.array(z.string()),
    }),
  ),
});

export const metricDetailSchema = z.object({
  name: z.string(),
  type: z.string(),
  label: z.string(),
  description: z.string(),
  composition: z.array(z.object({ role: z.string(), value: z.string() })),
  dimensions: z.array(z.string()),
  granularities: z.array(z.string()),
  semanticModels: z.array(z.string()),
  measures: z.array(
    z.object({ name: z.string(), agg: z.string(), expr: z.string() }),
  ),
});

export const dexIncidentSchema = z.object({
  subject: z.string(),
  severity: z.string(),
  state: z.string(),
  firstObserved: z.string().nullable(),
  lastObserved: z.string().nullable(),
  tests: z.array(z.string()),
  source: z.string(),
});

export type Coverage = z.output<typeof coverageSchema>;
export type MetricDetail = z.output<typeof metricDetailSchema>;
export type DexIncident = z.output<typeof dexIncidentSchema>;
