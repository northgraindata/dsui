/** Shapes shared by the server and the browser component. */
import { z } from "zod";

export const diagnosticSchema = z.object({
  filePath: z.string(),
  plugin: z.string(),
  rule: z.string(),
  severity: z.enum(["error", "warning"]),
  message: z.string(),
  help: z.string().default(""),
  url: z.string().optional(),
  line: z.number().default(0),
  column: z.number().default(0),
  category: z.string().default("Other"),
});
export type Diagnostic = z.output<typeof diagnosticSchema>;

export const scanStatusSchema = z.enum(["queued", "running", "done", "failed"]);

export const scanSummarySchema = z.object({
  id: z.string(),
  projectId: z.string(),
  status: scanStatusSchema,
  message: z.string(),
  createdAt: z.string(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  score: z.number().nullable(),
  label: z.string().nullable(),
  errors: z.number(),
  warnings: z.number(),
  files: z.number(),
});
export type ScanSummary = z.output<typeof scanSummarySchema>;

export const ruleGroupSchema = z.object({
  id: z.string(),
  rule: z.string(),
  category: z.string(),
  severity: z.enum(["error", "warning"]),
  count: z.number(),
  files: z.number(),
  message: z.string(),
  help: z.string(),
  url: z.string().nullable(),
});
export type RuleGroup = z.output<typeof ruleGroupSchema>;

export const fileGroupSchema = z.object({
  filePath: z.string(),
  errors: z.number(),
  warnings: z.number(),
});

export const scanDetailSchema = scanSummarySchema.extend({
  project: z
    .object({
      name: z.string(),
      adapter: z.string(),
      dbtVersion: z.string().nullable(),
      files: z.number(),
    })
    .nullable(),
  coverage: z
    .object({
      documentedModels: z.number(),
      testedModels: z.number(),
      totalModels: z.number(),
      documentedPercent: z.number(),
      testedPercent: z.number(),
    })
    .nullable(),
  rules: z.array(ruleGroupSchema),
  filesByCount: z.array(fileGroupSchema),
  /** Capped, so a huge project still opens; `truncated` says how many are missing. */
  diagnostics: z.array(diagnosticSchema),
  truncated: z.number(),
  skipped: z.array(z.object({ check: z.string(), reason: z.string() })),
});
export type ScanDetail = z.output<typeof scanDetailSchema>;

export const projectSourceSchema = z.enum(["config", "added", "dbt"]);

/** How often a scan may start by itself, in minutes. 0 is off. */
export const SCHEDULE_MINUTES = [0, 15, 60, 360, 1440] as const;

export const scheduleSchema = z.object({
  intervalMinutes: z.number(),
  nextRunAt: z.string().nullable(),
});
export type Schedule = z.output<typeof scheduleSchema>;

export const projectOverviewSchema = z.object({
  id: z.string(),
  name: z.string(),
  source: projectSourceSchema,
  /** The connected dbt service this project follows, when it does. */
  serviceName: z.string().nullable(),
  /** The icon of that connection, as DSUI shows it. */
  serviceIcon: z.string().nullable(),
  schedule: scheduleSchema,
  removable: z.boolean(),
  /** Why a scan cannot start, such as a dbt Cloud connection. */
  unavailable: z.string().nullable(),
  lastScan: scanSummarySchema.nullable(),
  /** Scores of the last finished scans, oldest first. */
  trend: z.array(z.number()),
});
export type ProjectOverview = z.output<typeof projectOverviewSchema>;

export const detectedServiceSchema = z.object({
  serviceId: z.string(),
  name: z.string(),
  method: z.enum(["local", "cloud", "push", "unknown"]),
  /** Set when a scan can use this connection. */
  usable: z.boolean(),
  iconUrl: z.string().nullable(),
  reason: z.string().nullable(),
  /** The id of the project already following this service. */
  linkedProjectId: z.string().nullable(),
});
export type DetectedService = z.output<typeof detectedServiceSchema>;

export const projectSettingsSchema = z.object({
  canAddByPath: z.boolean(),
  offline: z.boolean(),
});
