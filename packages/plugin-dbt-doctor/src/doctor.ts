import { spawn } from "node:child_process";
import { z } from "zod";
import type { DoctorConfig } from "./config.js";
import { diagnosticSchema } from "./contract.js";

const MAX_STDOUT_BYTES = 8 * 1024 * 1024;

/**
 * The host variables dbt-doctor gets. DSUI's own environment holds secrets, so
 * nothing else passes unless `passEnv` names it. `PATH` is needed to find
 * Node and, when it is installed, SQLFluff.
 */
const BASE_ENV = ["PATH", "HOME", "LANG", "LC_ALL", "LC_CTYPE", "TMPDIR"];

export function doctorEnvironment(
  passEnv: readonly string[],
  source: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  const environment: Record<string, string> = {
    DO_NOT_TRACK: "1",
    DBT_SEND_ANONYMOUS_USAGE_STATS: "false",
  };
  for (const name of [...BASE_ENV, ...passEnv]) {
    const value = source[name];
    if (value !== undefined) environment[name] = value;
  }
  return environment;
}

/** Arguments never include `--diff`, `--staged` or anything that reads git. */
export function doctorArguments(
  root: string,
  config: Pick<DoctorConfig, "offline">,
): string[] {
  return [
    root,
    "--json",
    "--full",
    "--fail-on",
    "none",
    ...(config.offline ? ["--offline"] : []),
  ];
}

export class DoctorOutputError extends Error {}

function execute(
  executable: string,
  args: readonly string[],
  options: {
    cwd: string;
    env: Record<string, string>;
    timeoutMs: number;
    signal?: AbortSignal;
  },
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, [...args], {
      cwd: options.cwd,
      env: options.env,
      shell: false,
      // Its own process group, so stopping a scan also stops SQLFluff and dbt.
      detached: true,
      // Diagnostics can quote local paths and are never shown.
      stdio: ["ignore", "pipe", "ignore"],
    });
    const chunks: Buffer[] = [];
    let size = 0;
    let failure: DoctorOutputError | undefined;
    const stop = (message: string) => {
      failure ??= new DoctorOutputError(message);
      if (child.pid === undefined) return;
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // The group already exited.
      }
    };
    const timer = setTimeout(
      () => stop("dbt Doctor took too long and was stopped"),
      options.timeoutMs,
    );
    const abort = () => stop("The scan was stopped before it finished");
    if (options.signal?.aborted) abort();
    else options.signal?.addEventListener("abort", abort, { once: true });
    const settle = () => {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", abort);
    };
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      // Truncated JSON is useless, so oversized output fails the whole scan.
      if (size > MAX_STDOUT_BYTES) stop("dbt Doctor printed too much output");
      else chunks.push(chunk);
    });
    child.once("error", () => {
      settle();
      reject(
        new DoctorOutputError("Could not start the dbt-doctor executable"),
      );
    });
    child.once("close", () => {
      settle();
      if (failure) reject(failure);
      else resolve(Buffer.concat(chunks).toString("utf8"));
    });
  });
}

const projectEntrySchema = z.object({
  project: z
    .object({
      projectName: z.string().default(""),
      adapter: z.string().default("unknown"),
      dbtVersion: z.string().nullish(),
      sourceFileCount: z.number().default(0),
    })
    .passthrough(),
  diagnostics: z.array(diagnosticSchema).default([]),
  score: z
    .object({ score: z.number(), label: z.string() })
    .nullable()
    .default(null),
  coverage: z
    .object({
      documentedModels: z.number(),
      totalModels: z.number(),
      documentedPercent: z.number(),
      testedModels: z.number(),
      testedPercent: z.number(),
    })
    .optional(),
  skippedChecks: z.array(z.string()).default([]),
  skippedCheckReasons: z.record(z.string()).optional(),
});

export const reportSchema = z.object({
  ok: z.boolean(),
  error: z
    .union([z.string(), z.object({ message: z.string() }).passthrough()])
    .nullish(),
  projects: z.array(projectEntrySchema).default([]),
  summary: z
    .object({
      score: z.number().nullable(),
      scoreLabel: z.string().nullable(),
    })
    .passthrough(),
});
export type DoctorReport = z.output<typeof reportSchema>;

/** Runs one scan and returns the parsed report, or says why there is none. */
export async function runDoctor(options: {
  config: DoctorConfig;
  root: string;
  signal?: AbortSignal;
}): Promise<{ report: DoctorReport; raw: string }> {
  const raw = await execute(
    options.config.executable,
    doctorArguments(options.root, options.config),
    {
      cwd: options.root,
      env: doctorEnvironment(options.config.passEnv, process.env),
      timeoutMs: options.config.commandTimeoutMs,
      signal: options.signal,
    },
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new DoctorOutputError("dbt Doctor did not print a JSON report");
  }
  const report = reportSchema.safeParse(parsed);
  if (!report.success)
    throw new DoctorOutputError("dbt Doctor printed a report DSUI cannot read");
  if (!report.data.ok) {
    const error = report.data.error;
    throw new DoctorOutputError(
      (typeof error === "string" ? error : error?.message) ||
        "dbt Doctor could not scan this project",
    );
  }
  return { report: report.data, raw };
}
