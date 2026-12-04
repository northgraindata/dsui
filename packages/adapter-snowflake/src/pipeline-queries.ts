export interface CopyLoadEntry {
  id: string;
  at: string;
  file: string;
  table: string;
  pipe: string | null;
  status: string;
  rows: number;
  error: string | null;
}

export interface PipeEntry {
  key: string;
  name: string;
  database: string;
  schema: string;
  stage: string;
  table: string;
  state: string;
  pending: number;
}

export interface StageFileEntry {
  path: string;
  size: number;
  modified: string;
}

export interface TaskEntry {
  key: string;
  name: string;
  database: string;
  schema: string;
  graph: string;
  warehouse: string;
  schedule: string | null;
  deps: string[];
  state: "started" | "suspended";
  suspendedByFailures: boolean;
  result: "SUCCEEDED" | "FAILED" | "SKIPPED" | "CANCELLED";
  last: string | null;
  error: string | null;
  history: string[];
  sql: string;
}

export interface DynamicTableEntry {
  key: string;
  name: string;
  database: string;
  schema: string;
  warehouse: string;
  targetLag: string;
  state: "SUCCEEDED" | "FAILED" | "UPSTREAM_FAILED";
  last: string | null;
  error: string | null;
  history: boolean[];
  sql: string;
}

export interface PipelineQueries {
  listCopyHistory(): Promise<CopyLoadEntry[]>;
  listPipes(): Promise<PipeEntry[]>;
  alterPipe(key: string, action: "pause" | "resume"): Promise<void>;
  listStageFiles(): Promise<StageFileEntry[]>;
  listTasks(): Promise<TaskEntry[]>;
  executeTask(key: string): Promise<void>;
  alterTask(key: string, action: "resume" | "suspend"): Promise<void>;
  listDynamicTables(): Promise<DynamicTableEntry[]>;
  refreshDynamicTable(key: string): Promise<void>;
}

type Binds = readonly (string | number | boolean | null)[];
type Run = (
  sql: string,
  maxRows: number,
  binds?: Binds,
) => Promise<Record<string, unknown>[]>;

function quoteIdent(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function quoteQualified(key: string): string {
  return key.split(".").map(quoteIdent).join(".");
}

function str(value: unknown): string {
  return value == null ? "" : String(value);
}

function optStr(value: unknown): string | null {
  return value == null || value === "" ? null : String(value);
}

function parseArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.trim().startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return typeof value === "string" && value.trim()
    ? value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
}

function parseCopyIntoTarget(definition: string): {
  table: string;
  stage: string;
} {
  const intoMatch = /\bCOPY\s+INTO\s+([^\s(]+)/i.exec(definition);
  const fromMatch = /\bFROM\s+@([^\s;)]+)/i.exec(definition);
  return {
    table: intoMatch?.[1] ?? "",
    stage: fromMatch?.[1] ?? "",
  };
}

async function tryRows(
  run: Run,
  sql: string,
  maxRows: number,
  binds?: Binds,
): Promise<Record<string, unknown>[]> {
  try {
    return await run(sql, maxRows, binds);
  } catch {
    return [];
  }
}

export function createPipelineQueries(
  run: Run,
  execute: (sql: string, maxRows: number) => Promise<unknown>,
): PipelineQueries {
  return {
    async listCopyHistory() {
      const result = await tryRows(
        run,
        `SELECT FILE_NAME AS "file", TABLE_CATALOG_NAME AS "db", TABLE_SCHEMA_NAME AS "schema", TABLE_NAME AS "table", PIPE_CATALOG_NAME || '.' || PIPE_SCHEMA_NAME || '.' || PIPE_NAME AS "pipe", STATUS AS "status", ROW_COUNT AS "rows", FIRST_ERROR_MESSAGE AS "error", LAST_LOAD_TIME AS "at" FROM SNOWFLAKE.ACCOUNT_USAGE.COPY_HISTORY WHERE LAST_LOAD_TIME >= DATEADD('day', -14, CURRENT_TIMESTAMP()) ORDER BY LAST_LOAD_TIME DESC LIMIT 200`,
        200,
      );
      return result.map((row, idx) => {
        const table = [str(row.db), str(row.schema), str(row.table)]
          .filter(Boolean)
          .join(".");
        const rawPipe = optStr(row.pipe);
        return {
          id: `${str(row.at)}-${idx}`,
          at: str(row.at),
          file: str(row.file),
          table,
          pipe: rawPipe && !rawPipe.includes("null") ? rawPipe : null,
          status: str(row.status) || "Loaded",
          rows: Number(row.rows ?? 0),
          error: optStr(row.error),
        };
      });
    },

    async listPipes() {
      const pipeRows = await tryRows(run, "SHOW PIPES IN ACCOUNT", 500);
      return Promise.all(
        pipeRows.map(async (row) => {
          const database = str(row.database_name);
          const schema = str(row.schema_name);
          const name = str(row.name);
          const key = `${database}.${schema}.${name}`;
          const parsed = parseCopyIntoTarget(str(row.definition));
          let state = "RUNNING";
          let pending = 0;
          const statusRows = await tryRows(
            run,
            `SELECT SYSTEM$PIPE_STATUS(?) AS "status"`,
            1,
            [key],
          );
          const rawStatus = optStr(statusRows[0]?.status);
          if (rawStatus) {
            try {
              const info = JSON.parse(rawStatus) as Record<string, unknown>;
              state = str(info.executionState) || state;
              pending = Number(info.pendingFileCount ?? 0);
            } catch {
              // Keep default status if JSON parsing fails.
            }
          }
          return {
            key,
            name,
            database,
            schema,
            stage: parsed.stage,
            table: parsed.table,
            state,
            pending,
          };
        }),
      );
    },

    async alterPipe(key, action) {
      const paused = action === "pause" ? "TRUE" : "FALSE";
      await execute(
        `ALTER PIPE ${quoteQualified(key)} SET PIPE_EXECUTION_PAUSED = ${paused}`,
        1,
      );
    },

    async listStageFiles() {
      const stages = await tryRows(run, "SHOW STAGES IN ACCOUNT", 100);
      const files: StageFileEntry[] = [];
      for (const stage of stages.slice(0, 10)) {
        const key = [
          str(stage.database_name),
          str(stage.schema_name),
          str(stage.name),
        ]
          .filter(Boolean)
          .join(".");
        if (!key) continue;
        const listed = await tryRows(run, `LIST @${quoteQualified(key)}`, 200);
        for (const item of listed) {
          files.push({
            path: `@${key}/${str(item.name).replace(/^\/+/, "")}`,
            size: Number(item.size ?? 0),
            modified: str(item.last_modified),
          });
        }
      }
      return files;
    },

    async listTasks() {
      const [taskRows, historyRows] = await Promise.all([
        tryRows(run, "SHOW TASKS IN ACCOUNT", 500),
        tryRows(
          run,
          `SELECT DATABASE_NAME AS "db", SCHEMA_NAME AS "schema", NAME AS "name", STATE AS "state", ERROR_MESSAGE AS "error", SCHEDULED_TIME AS "at" FROM SNOWFLAKE.ACCOUNT_USAGE.TASK_HISTORY WHERE SCHEDULED_TIME >= DATEADD('day', -7, CURRENT_TIMESTAMP()) ORDER BY SCHEDULED_TIME DESC LIMIT 1000`,
          1_000,
        ),
      ]);

      const historyByKey = new Map<
        string,
        { states: string[]; last: string | null; error: string | null }
      >();
      for (const h of historyRows) {
        const key = `${str(h.db)}.${str(h.schema)}.${str(h.name)}`;
        const entry = historyByKey.get(key) ?? {
          states: [],
          last: null,
          error: null,
        };
        const state = str(h.state);
        if (entry.states.length < 14 && state) {
          entry.states.push(state);
        }
        if (!entry.last) {
          entry.last = optStr(h.at);
          entry.error = optStr(h.error);
        }
        historyByKey.set(key, entry);
      }

      return taskRows.map((row) => {
        const database = str(row.database_name);
        const schema = str(row.schema_name);
        const name = str(row.name);
        const key = `${database}.${schema}.${name}`;
        const deps = parseArray(row.predecessors);
        const hist = historyByKey.get(key);
        const latestState = hist?.states[0] ?? "SUCCEEDED";
        const result: TaskEntry["result"] =
          latestState === "FAILED" ||
          latestState === "SKIPPED" ||
          latestState === "CANCELLED"
            ? latestState
            : "SUCCEEDED";
        const state: TaskEntry["state"] =
          str(row.state).toLowerCase() === "started" ? "started" : "suspended";
        const rootName = str(row.root_task_id) ? name : name;
        return {
          key,
          name,
          database,
          schema,
          graph: deps.length ? (deps[0] ?? key) : rootName,
          warehouse: str(row.warehouse),
          schedule: optStr(row.schedule),
          deps,
          state,
          suspendedByFailures: state === "suspended" && result === "FAILED",
          result,
          last: hist?.last ?? optStr(row.created_on),
          error: hist?.error ?? optStr(row.error_message),
          history: hist ? [...hist.states].reverse() : [],
          sql: str(row.definition),
        };
      });
    },

    async executeTask(key) {
      await execute(`EXECUTE TASK ${quoteQualified(key)}`, 1);
    },

    async alterTask(key, action) {
      const verb = action === "resume" ? "RESUME" : "SUSPEND";
      await execute(`ALTER TASK ${quoteQualified(key)} ${verb}`, 1);
    },

    async listDynamicTables() {
      const dtRows = await tryRows(run, "SHOW DYNAMIC TABLES IN ACCOUNT", 500);
      return Promise.all(
        dtRows.map(async (row) => {
          const database = str(row.database_name);
          const schema = str(row.schema_name);
          const name = str(row.name);
          const key = `${database}.${schema}.${name}`;
          const refreshRows = await tryRows(
            run,
            `SELECT STATE AS "state", STATE_MESSAGE AS "error", REFRESH_START_TIME AS "at" FROM TABLE(${quoteIdent(database)}.INFORMATION_SCHEMA.DYNAMIC_TABLE_REFRESH_HISTORY(NAME => ?)) ORDER BY REFRESH_START_TIME DESC LIMIT 14`,
            14,
            [key],
          );
          const latest = refreshRows[0];
          const rawState = str(latest?.state || row.scheduling_state);
          const state: DynamicTableEntry["state"] =
            rawState === "FAILED"
              ? "FAILED"
              : rawState === "UPSTREAM_FAILED"
                ? "UPSTREAM_FAILED"
                : "SUCCEEDED";
          return {
            key,
            name,
            database,
            schema,
            warehouse: str(row.warehouse),
            targetLag: str(row.target_lag),
            state,
            last: optStr(latest?.at) ?? optStr(row.data_timestamp),
            error: state === "SUCCEEDED" ? null : optStr(latest?.error),
            history: refreshRows
              .map((r) => str(r.state) === "SUCCEEDED")
              .reverse(),
            sql: str(row.text),
          };
        }),
      );
    },

    async refreshDynamicTable(key) {
      await execute(`ALTER DYNAMIC TABLE ${quoteQualified(key)} REFRESH`, 1);
    },
  };
}
