import { randomUUID } from "node:crypto";
import {
  PluginRequestError,
  type PluginStorage,
} from "@northgraindata/dsui-plugin-sdk";
import type { z } from "zod";
import {
  type Diagnostic,
  type RuleGroup,
  type ScanDetail,
  type ScanSummary,
  scanStatusSchema,
} from "./contract.js";
import { database } from "./database.js";
import { type DoctorReport, reportSchema } from "./doctor.js";

const KEPT_SCANS_PER_PROJECT = 60;
const MAX_DIAGNOSTICS = 1500;

type Row = {
  id: string;
  project_id: string;
  status: string;
  message: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  score: number | null;
  label: string | null;
  errors: number;
  warnings: number;
  files: number;
};

const COLUMNS =
  "id, project_id, status, message, created_at, started_at, finished_at, score, label, errors, warnings, files";

function summary(row: Row): ScanSummary {
  return {
    id: row.id,
    projectId: row.project_id,
    status: scanStatusSchema.catch("failed").parse(row.status),
    message: row.message,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    score: row.score,
    label: row.label,
    errors: row.errors,
    warnings: row.warnings,
    files: row.files,
  };
}

/** Records the scan first, so it shows as queued as soon as this returns. */
export function createScan(storage: PluginStorage, projectId: string): string {
  const db = database(storage);
  const id = randomUUID();
  db.transaction(() => {
    const active = db
      .query(
        "SELECT 1 FROM scans WHERE project_id = ? AND status IN ('queued', 'running')",
      )
      .get(projectId);
    if (active)
      throw new PluginRequestError(
        `A scan is already running for project "${projectId}"`,
        409,
      );
    db.query(
      "INSERT INTO scans (id, project_id, status, message, created_at) VALUES (?, ?, 'queued', '', ?)",
    ).run(id, projectId, new Date().toISOString());
    db.query(
      `DELETE FROM scans WHERE project_id = ? AND id NOT IN (
         SELECT id FROM scans WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?)`,
    ).run(projectId, projectId, KEPT_SCANS_PER_PROJECT);
  }).immediate();
  return id;
}

/** Claims a queued scan. False when it was already finished or interrupted. */
export function startScan(storage: PluginStorage, scanId: string): boolean {
  return (
    database(storage)
      .query(
        "UPDATE scans SET status = 'running', started_at = ? WHERE id = ? AND status = 'queued'",
      )
      .run(new Date().toISOString(), scanId).changes === 1
  );
}

export function finishScan(
  storage: PluginStorage,
  scanId: string,
  report: DoctorReport,
  raw: string,
): void {
  const entry = report.projects[0];
  const diagnostics = entry?.diagnostics ?? [];
  const errors = diagnostics.filter((item) => item.severity === "error").length;
  database(storage)
    .query(
      `UPDATE scans SET status = 'done', message = '', finished_at = ?, score = ?, label = ?,
         errors = ?, warnings = ?, files = ?, report = ?
       WHERE id = ? AND status = 'running'`,
    )
    .run(
      new Date().toISOString(),
      entry?.score?.score ?? report.summary.score,
      entry?.score?.label ?? report.summary.scoreLabel,
      errors,
      diagnostics.length - errors,
      new Set(diagnostics.map((item) => item.filePath)).size,
      raw,
      scanId,
    );
}

export function failScan(
  storage: PluginStorage,
  scanId: string,
  message: string,
): void {
  database(storage)
    .query(
      `UPDATE scans SET status = 'failed', message = ?, finished_at = ?
       WHERE id = ? AND status IN ('queued', 'running')`,
    )
    .run(message, new Date().toISOString(), scanId);
}

/** A scan cut off by a restart would otherwise block its project forever. */
export function interruptScans(
  storage: PluginStorage,
  message: string,
  scanId?: string,
): void {
  const db = database(storage);
  const sql = `UPDATE scans SET status = 'failed', message = ?, finished_at = ?
     WHERE status IN ('queued', 'running')${scanId ? " AND id = ?" : ""}`;
  const args = [message, new Date().toISOString(), ...(scanId ? [scanId] : [])];
  db.query(sql).run(...args);
}

export function listScans(
  storage: PluginStorage,
  projectId: string,
  limit = 30,
): ScanSummary[] {
  return (
    database(storage)
      .query(
        `SELECT ${COLUMNS} FROM scans WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?`,
      )
      .all(projectId, limit) as Row[]
  ).map(summary);
}

/** Scores of the last finished scans, oldest first. */
export function trendOf(storage: PluginStorage, projectId: string): number[] {
  return (
    database(storage)
      .query(
        `SELECT score FROM scans WHERE project_id = ? AND status = 'done' AND score IS NOT NULL
         ORDER BY created_at DESC, rowid DESC LIMIT 20`,
      )
      .all(projectId) as { score: number }[]
  )
    .map((row) => row.score)
    .reverse();
}

function groupRules(diagnostics: readonly Diagnostic[]): RuleGroup[] {
  const groups = new Map<string, RuleGroup & { fileSet: Set<string> }>();
  for (const item of diagnostics) {
    const id = `${item.plugin}/${item.rule}`;
    const group = groups.get(id) ?? {
      id,
      rule: item.rule,
      category: item.category,
      severity: item.severity,
      count: 0,
      files: 0,
      message: item.message,
      help: item.help,
      url: item.url ?? null,
      fileSet: new Set<string>(),
    };
    group.count++;
    group.fileSet.add(item.filePath);
    if (item.severity === "error") group.severity = "error";
    groups.set(id, group);
  }
  return [...groups.values()]
    .map(({ fileSet, ...group }) => ({ ...group, files: fileSet.size }))
    .sort(
      (a, b) =>
        Number(b.severity === "error") - Number(a.severity === "error") ||
        b.count - a.count ||
        a.rule.localeCompare(b.rule),
    );
}

function groupFiles(diagnostics: readonly Diagnostic[]) {
  const files = new Map<string, { errors: number; warnings: number }>();
  for (const item of diagnostics) {
    const file = files.get(item.filePath) ?? { errors: 0, warnings: 0 };
    if (item.severity === "error") file.errors++;
    else file.warnings++;
    files.set(item.filePath, file);
  }
  return [...files.entries()]
    .map(([filePath, counts]) => ({ filePath, ...counts }))
    .sort(
      (a, b) =>
        b.errors - a.errors ||
        b.warnings - a.warnings ||
        a.filePath.localeCompare(b.filePath),
    );
}

/** One scan with its findings, or the newest finished one when no id is given. */
export function readScan(
  storage: PluginStorage,
  projectId: string,
  scanId?: string,
): ScanDetail | null {
  const row = database(storage)
    .query(
      scanId
        ? `SELECT ${COLUMNS}, report FROM scans WHERE project_id = ? AND id = ?`
        : `SELECT ${COLUMNS}, report FROM scans WHERE project_id = ? AND status = 'done'
           ORDER BY created_at DESC, rowid DESC LIMIT 1`,
    )
    .get(...(scanId ? [projectId, scanId] : [projectId])) as
    | (Row & { report: string | null })
    | undefined;
  if (!row) return null;
  const base = {
    ...summary(row),
    project: null,
    coverage: null,
    rules: [],
    filesByCount: [],
    diagnostics: [],
    truncated: 0,
    skipped: [],
  } satisfies ScanDetail;
  if (!row.report) return base;
  let parsed: z.SafeParseReturnType<unknown, DoctorReport>;
  try {
    parsed = reportSchema.safeParse(JSON.parse(row.report));
  } catch {
    return base;
  }
  const entry = parsed.success ? parsed.data.projects[0] : undefined;
  if (!entry) return base;
  const reasons = entry.skippedCheckReasons ?? {};
  return {
    ...base,
    project: {
      name: entry.project.projectName,
      adapter: entry.project.adapter,
      dbtVersion: entry.project.dbtVersion ?? null,
      files: entry.project.sourceFileCount,
    },
    coverage: entry.coverage ?? null,
    rules: groupRules(entry.diagnostics),
    filesByCount: groupFiles(entry.diagnostics),
    diagnostics: entry.diagnostics.slice(0, MAX_DIAGNOSTICS),
    truncated: Math.max(0, entry.diagnostics.length - MAX_DIAGNOSTICS),
    skipped: entry.skippedChecks.map((check) => ({
      check,
      reason: reasons[check] ?? "",
    })),
  };
}
