import { statfsSync, statSync } from "node:fs";
import { dirname } from "node:path";
import type { DuckDBConnection } from "@duckdb/node-api";
import { DuckDBInstance } from "@duckdb/node-api";
import type {
  CatalogItem,
  DuckDbClient,
  DuckDbConfig,
  QueryResult,
} from "./context.js";
import { onServer, QUACK_ALIAS } from "./quack.js";

// Table previews take an explicit LIMIT from the caller; clamp it so a bad
// input can't request an unbounded preview. Ad-hoc reads are intentionally
// uncapped: the engine materializes the full result before this layer sees
// it, so a row-count check here never protected the server — and the browser
// renders result rows virtualized (see decision 0014).
const PREVIEW_MAX_ROWS = 10_000;

const CONCURRENCY_DOCS = "https://duckdb.org/docs/stable/connect/concurrency";

/**
 * Translates a file-lock failure into guidance. DuckDB takes an OS-level
 * lock per database file, so a second process (or server) opening the same
 * file fails instead of queuing. Returns null for unrelated errors.
 */
export function lockConflictMessage(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error);
  if (!/could not set lock on file|conflicting lock is held/i.test(message))
    return null;
  return (
    "Database file is locked by another process. DuckDB allows limited " +
    "concurrent access per file — close the other connection before retrying. " +
    `See ${CONCURRENCY_DOCS}`
  );
}

// Exact row counts are cached briefly: counting large tables on every
// overview load is expensive, and run-query clears the cache through
// execute(), so a write never serves a stale count for long.
const ROW_COUNT_TTL_MS = 60_000;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

function parseBytes(value: string): number {
  const match = /([\d.]+)\s*(bytes?|KiB|MiB|GiB|TiB)/i.exec(value);
  if (!match) return 0;
  const unit = match[2]?.toLocaleLowerCase();
  const factor =
    unit === "kib"
      ? 1024
      : unit === "mib"
        ? 1024 ** 2
        : unit === "gib"
          ? 1024 ** 3
          : unit === "tib"
            ? 1024 ** 4
            : 1;
  return Number(match[1]) * factor;
}

/**
 * Real DuckDB client over `@duckdb/node-api`. Each instance owns one
 * `DuckDBInstance` and one connection; `dispose` closes both. Results are
 * read with the client's JSON conversion, which yields browser-safe values
 * (BIGINT/HUGEINT/DECIMAL -> string, DATE -> "YYYY-MM-DD", nested lists and
 * structs preserved).
 */
export function createDuckDbClient(config: DuckDbConfig): DuckDbClient {
  let instance: DuckDBInstance | undefined;
  let connection: DuckDBConnection | undefined;
  const rowCounts = new Map<string, { rows: number; at: number }>();
  const loadedAt = new Map<string, string>();
  const startupExtensions = new Set<string>();
  let disableAutoload = false;
  /** The database is a Quack server's, and statements run there. */
  const served = config.method === "quack";

  const qualifier = (database: string, schema: string): string =>
    `${quote(database)}.${quote(schema)}`;
  const qualified = (database: string, schema: string, name: string): string =>
    `${qualifier(database, schema)}.${quote(name)}`;

  async function connect(): Promise<DuckDBConnection> {
    if (connection) return connection;
    const options: Record<string, string> = {};
    if (config.readOnly) options.access_mode = "READ_ONLY";
    if (disableAutoload) options.autoload_known_extensions = "false";
    const target =
      config.method === "quack"
        ? ":memory:"
        : (config.path ?? config.url ?? ":memory:");
    validateConnectionTarget(config);
    try {
      instance = await DuckDBInstance.create(target, options);
      connection = await instance.connect();
      startupExtensions.clear();
      const startup = await connection.runAndReadAll(
        "SELECT extension_name FROM duckdb_extensions() WHERE loaded",
      );
      for (const row of startup.getRowObjectsJson())
        startupExtensions.add(String(row.extension_name));
    } catch (error) {
      const guidance = lockConflictMessage(error);
      if (guidance) throw new Error(guidance);
      throw error;
    }
    if (served) {
      try {
        await attachQuack(connection);
      } catch (error) {
        // A kept connection without the server would answer for an empty one.
        connection.closeSync();
        connection = undefined;
        instance?.closeSync();
        instance = undefined;
        throw error;
      }
    } else if (config.url) await attachRemote(connection);
    return connection;
  }

  async function attachRemote(conn: DuckDBConnection): Promise<void> {
    const url = config.url;
    if (!url) return;
    const secretClauses: string[] = [];
    const method = config.method ?? "s3";
    const secretType = method === "gcs" ? "GCS" : method === "r2" ? "R2" : "S3";
    const keyId =
      method === "gcs"
        ? config.gcsKeyId
        : method === "r2"
          ? config.r2KeyId
          : config.s3AccessKeyId;
    const secret =
      method === "gcs"
        ? config.gcsSecret
        : method === "r2"
          ? config.r2Secret
          : config.s3SecretAccessKey;
    const accountId = method === "r2" ? config.r2AccountId : undefined;
    if (keyId) secretClauses.push(`KEY_ID '${escapeString(keyId)}'`);
    if (secret) secretClauses.push(`SECRET '${escapeString(secret)}'`);
    if (config.s3SessionToken && method === "s3")
      secretClauses.push(
        `SESSION_TOKEN '${escapeString(config.s3SessionToken)}'`,
      );
    if (config.s3Region && method === "s3")
      secretClauses.push(`REGION '${escapeString(config.s3Region)}'`);
    if (config.s3Endpoint && method === "s3")
      secretClauses.push(`ENDPOINT '${escapeString(config.s3Endpoint)}'`);
    if (accountId)
      secretClauses.push(`ACCOUNT_ID '${escapeString(accountId)}'`);
    if (method === "azure" && config.connectionString)
      secretClauses.push(
        `CONNECTION_STRING '${escapeString(config.connectionString)}'`,
      );
    const createSecret = secretClauses.length
      ? `CREATE OR REPLACE SECRET dsui_remote ${secretOptions(method === "azure" ? "AZURE" : secretType, secretClauses)};`
      : "";
    if (createSecret) await conn.run(createSecret);
  }

  async function attachQuack(conn: DuckDBConnection): Promise<void> {
    const uri = config.uri ?? "quack:localhost";
    const options = [
      config.token ? `TOKEN '${escapeString(config.token)}'` : "",
      `DISABLE_SSL ${config.disableSsl ? "true" : "false"}`,
      "TYPE quack",
    ].filter(Boolean);
    await conn.run(
      `ATTACH '${escapeString(uri)}' AS ${quote(QUACK_ALIAS)} (${options.join(", ")})`,
    );
  }

  async function read(
    sql: string,
    values?: (string | number | boolean | null)[],
  ): Promise<QueryResult> {
    const conn = await connect();
    const reader = served
      ? await conn.runAndReadAll(onServer(sql, values))
      : await conn.runAndReadAll(sql, values);
    await reader.readAll();
    const rows = reader.getRowObjectsJson() as Record<string, unknown>[];
    return {
      columns: reader.columnNames(),
      columnTypes: reader.columnTypes().map(String),
      rows,
    };
  }

  async function run(sql: string): Promise<number> {
    const conn = await connect();
    const result = await conn.run(served ? onServer(sql) : sql);
    return result.rowsChanged;
  }

  return {
    dispose() {
      connection?.closeSync();
      connection = undefined;
      instance?.closeSync();
      instance = undefined;
    },
    interrupt() {
      connection?.interrupt();
    },
    async getOverview() {
      const result = await read(`
        SELECT
          version() AS version,
          (SELECT count(*) FROM duckdb_databases()
            WHERE database_name NOT IN ('system', 'temp')) AS databases,
          (SELECT count(*) FROM duckdb_schemas()
            WHERE database_name NOT IN ('system', 'temp')) AS schemas,
          (SELECT count(*) FROM duckdb_tables()
            WHERE database_name NOT IN ('system', 'temp')) AS tables,
          (SELECT count(*) FROM duckdb_views()
            WHERE database_name NOT IN ('system', 'temp')) AS views,
          (SELECT count(*) FROM duckdb_extensions() WHERE installed) AS extensions,
          (SELECT current_setting('threads')) AS threads,
          (SELECT coalesce(sum(used_blocks * block_size), 0)
            FROM pragma_database_size()
            WHERE database_name NOT IN ('system', 'temp')) AS total_bytes
      `);
      const row = result.rows[0] ?? {};
      const totalSizeBytes = Number(row.total_bytes ?? 0);
      return {
        version: String(row.version ?? ""),
        databases: Number(row.databases ?? 0),
        schemas: Number(row.schemas ?? 0),
        tables: Number(row.tables ?? 0),
        views: Number(row.views ?? 0),
        extensions: Number(row.extensions ?? 0),
        threads: Number(row.threads ?? 0),
        totalSizeBytes,
        totalSize: formatBytes(totalSizeBytes),
      };
    },
    async databaseStats() {
      const databases = (await this.listDatabases()).filter(
        (database) => database.name !== "system" && database.name !== "temp",
      );
      const stats = await Promise.all(
        databases.map(async (database) => {
          const result = await read(
            `SELECT
              (SELECT count(*) FROM duckdb_schemas() WHERE database_name = ?) AS schemas,
              (SELECT count(*) FROM duckdb_tables() WHERE database_name = ?) AS tables,
              (SELECT count(*) FROM duckdb_views() WHERE database_name = ?) AS views`,
            [database.name, database.name, database.name],
          );
          const row = result.rows[0] ?? {};
          return {
            database: database.name,
            schemas: Number(row.schemas ?? 0),
            tables: Number(row.tables ?? 0),
            views: Number(row.views ?? 0),
          };
        }),
      );
      return stats;
    },
    async countRows(database, schema, table) {
      const key = `${database}.${schema}.${table}`;
      const cached = rowCounts.get(key);
      if (cached && Date.now() - cached.at < ROW_COUNT_TTL_MS)
        return cached.rows;
      const result = await read(
        `SELECT count(*) AS n FROM ${qualified(database, schema, table)}`,
      );
      const rows = Number(result.rows[0]?.n ?? 0);
      rowCounts.set(key, { rows, at: Date.now() });
      return rows;
    },
    async tableDataBytes(database) {
      const list = await read(
        `SELECT database_name, schema_name, table_name FROM duckdb_tables()
          WHERE database_name NOT IN ('system', 'temp')
          ${database ? "AND database_name = ?" : ""}`,
        database ? [database] : [],
      );
      const sizeRow = await read(
        `SELECT block_size FROM pragma_database_size() LIMIT 1`,
      ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
      const blockSize = Number(sizeRow.rows[0]?.block_size ?? 0);
      if (!blockSize) return 0;
      const blocks = new Set<number>();
      const tableBlocks = async (schema: string, table: string) => {
        try {
          return await read(
            `SELECT DISTINCT block_id FROM pragma_storage_info('${escapeString(`${schema}.${table}`)}')`,
          );
        } catch {
          return { rows: [] as Record<string, unknown>[] };
        }
      };
      for (const row of list.rows) {
        const schema = String(row.schema_name ?? "");
        const table = String(row.table_name ?? "");
        if (!schema || !table) continue;
        const info = await tableBlocks(schema, table);
        for (const entry of info.rows) {
          const block = Number(entry.block_id);
          if (Number.isFinite(block) && block >= 0) blocks.add(block);
        }
      }
      return blocks.size * blockSize;
    },
    async storageSummary(database) {
      const databases = await this.listDatabases();
      const visible = databases.filter(
        (entry) => entry.name !== "system" && entry.name !== "temp",
      );
      const target =
        (database
          ? visible.find((entry) => entry.name === database)
          : undefined) ?? visible[0];
      if (!target)
        return {
          database: database ?? "",
          path: null,
          sizeBytes: 0,
          size: "0 B",
          freeBytes: 0,
          free: "—",
          diskBytes: 0,
          walBytes: 0,
          wal: "0 B",
        };
      const result = await read(
        `SELECT used_blocks, free_blocks, block_size, wal_size FROM pragma_database_size() WHERE database_name = ?`,
        [target.name],
      );
      const row = result.rows[0] ?? {};
      const sizeBytes =
        Number(row.used_blocks ?? 0) * Number(row.block_size ?? 0);
      const freeBytes =
        Number(row.free_blocks ?? 0) * Number(row.block_size ?? 0);
      const walBytes = parseBytes(String(row.wal_size ?? "0 bytes"));
      let diskBytes = 0;
      // A server's path names a file on its machine, so this disk says nothing.
      if (!served)
        try {
          const stats = statfsSync(
            target.path ? dirname(target.path) : process.cwd(),
          );
          diskBytes = stats.blocks * stats.bsize;
        } catch {
          diskBytes = 0;
        }
      return {
        database: target.name,
        path: target.path,
        sizeBytes,
        size: formatBytes(sizeBytes),
        freeBytes,
        free: formatBytes(freeBytes),
        diskBytes,
        walBytes,
        wal: formatBytes(walBytes),
      };
    },
    async listDatabases() {
      const result = await read(
        `SELECT database_name, path, internal, readonly FROM duckdb_databases() ORDER BY database_name`,
      );
      return result.rows.map((row) => ({
        name: String(row.database_name),
        path: row.path === null ? null : String(row.path),
        internal: Boolean(row.internal),
        readonly: Boolean(row.readonly),
      }));
    },
    async getDatabase(database) {
      const databases = await this.listDatabases();
      return databases.find((db) => db.name === database) ?? null;
    },
    async databaseSize(database) {
      const sql = database
        ? `SELECT database_name AS name, database_size FROM pragma_database_size() WHERE database_name = ?`
        : `SELECT database_name AS name, database_size FROM pragma_database_size()`;
      return read(sql, database ? [database] : []);
    },
    async listSchemas(database) {
      const result = await read(
        `SELECT schema_name FROM duckdb_schemas() WHERE database_name = ? ORDER BY schema_name`,
        [database],
      );
      return result.rows.map((row) => ({
        database,
        name: String(row.schema_name),
      }));
    },
    async listTables(database, schema) {
      const result = await read(
        `SELECT table_name, sql FROM duckdb_tables() WHERE database_name = ? AND schema_name = ? ORDER BY table_name`,
        [database, schema],
      );
      return result.rows.map((row) => ({
        database,
        schema,
        name: String(row.table_name),
        type: "BASE TABLE",
      }));
    },
    async listViews(database, schema) {
      const result = await read(
        `SELECT view_name FROM duckdb_views() WHERE database_name = ? AND schema_name = ? ORDER BY view_name`,
        [database, schema],
      );
      return result.rows.map((row) => ({
        database,
        schema,
        name: String(row.view_name),
      }));
    },
    async listCatalogItems() {
      const result = await read(`
        SELECT database_name, schema_name, table_name AS name,
          'table' AS kind, estimated_size AS rows, column_count AS columns,
          index_count AS indexes, NULL::VARCHAR AS parameters,
          sql AS definition, NULL::BIGINT AS last_value,
          NULL::BIGINT AS start_value, NULL::BIGINT AS increment_by
        FROM duckdb_tables()
        WHERE NOT internal AND database_name NOT IN ('system', 'temp')
        UNION ALL
        SELECT database_name, schema_name, view_name AS name,
          'view' AS kind, NULL::BIGINT AS rows, column_count AS columns,
          NULL::BIGINT AS indexes, NULL::VARCHAR AS parameters,
          sql AS definition, NULL::BIGINT AS last_value,
          NULL::BIGINT AS start_value, NULL::BIGINT AS increment_by
        FROM duckdb_views()
        WHERE NOT internal AND database_name NOT IN ('system', 'temp')
        UNION ALL
        SELECT database_name, schema_name, function_name AS name,
          'macro' AS kind, NULL::BIGINT AS rows, NULL::BIGINT AS columns,
          NULL::BIGINT AS indexes, parameters::VARCHAR AS parameters,
          macro_definition AS definition, NULL::BIGINT AS last_value,
          NULL::BIGINT AS start_value, NULL::BIGINT AS increment_by
        FROM duckdb_functions()
        WHERE function_type IN ('macro', 'table_macro') AND NOT internal
          AND database_name NOT IN ('system', 'temp')
        UNION ALL
        SELECT database_name, schema_name, sequence_name AS name,
          'sequence' AS kind, NULL::BIGINT AS rows, NULL::BIGINT AS columns,
          NULL::BIGINT AS indexes, NULL::VARCHAR AS parameters,
          sql AS definition, last_value, start_value, increment_by
        FROM duckdb_sequences()
        WHERE NOT temporary AND database_name NOT IN ('system', 'temp')
        ORDER BY database_name, schema_name, name
      `);
      return result.rows.map((row): CatalogItem => {
        const item: CatalogItem = {
          database: String(row.database_name ?? ""),
          schema: String(row.schema_name ?? ""),
          name: String(row.name ?? ""),
          kind: row.kind as CatalogItem["kind"],
        };
        if (row.rows !== null && row.rows !== undefined)
          item.rows = Number(row.rows);
        if (row.columns !== null && row.columns !== undefined)
          item.columns = Number(row.columns);
        if (row.indexes !== null && row.indexes !== undefined)
          item.indexes = Number(row.indexes);
        if (row.parameters !== null && row.parameters !== undefined)
          item.parameters = String(row.parameters);
        if (row.definition !== null && row.definition !== undefined)
          item.definition = String(row.definition);
        if (row.start_value !== null && row.start_value !== undefined)
          item.sequence = {
            last:
              row.last_value === null || row.last_value === undefined
                ? null
                : Number(row.last_value),
            start: Number(row.start_value),
            increment: Number(row.increment_by),
          };
        return item;
      });
    },
    async getColumns(database, schema, table) {
      const result = await read(
        `SELECT c.column_name, c.data_type, c.is_nullable,
          EXISTS (
            SELECT 1 FROM duckdb_constraints() AS constraint_info
            WHERE constraint_info.database_name = c.database_name
              AND constraint_info.schema_name = c.schema_name
              AND constraint_info.table_name = c.table_name
              AND constraint_info.constraint_type = 'PRIMARY KEY'
              AND list_contains(constraint_info.constraint_column_names, c.column_name)
          ) AS is_primary
        FROM duckdb_columns() AS c
        WHERE c.database_name = ? AND c.schema_name = ? AND c.table_name = ?
        ORDER BY c.column_index`,
        [database, schema, table],
      );
      return result.rows.map((row) => ({
        name: String(row.column_name),
        type: String(row.data_type),
        nullable: row.is_nullable !== false,
        primary: row.is_primary === true,
      }));
    },
    async previewTable(database, schema, table, limit = 100) {
      return read(
        `SELECT * FROM ${qualified(database, schema, table)} LIMIT ${Math.max(1, Math.min(limit, PREVIEW_MAX_ROWS))}`,
      );
    },
    async getTableDdl(database, schema, table) {
      const result = await read(
        `SELECT sql FROM duckdb_tables() WHERE database_name = ? AND schema_name = ? AND table_name = ?`,
        [database, schema, table],
      );
      const sql = result.rows[0]?.sql;
      return sql === null || sql === undefined ? "" : String(sql);
    },
    async getViewDdl(database, schema, view) {
      const result = await read(
        `SELECT sql FROM duckdb_views() WHERE database_name = ? AND schema_name = ? AND view_name = ?`,
        [database, schema, view],
      );
      const sql = result.rows[0]?.sql;
      return sql === null || sql === undefined ? "" : String(sql);
    },
    async summarizeTable(database, schema, table) {
      return read(`SUMMARIZE ${qualified(database, schema, table)}`);
    },
    async listSequences(database, schema) {
      const result = await read(
        `SELECT sequence_name FROM duckdb_sequences() WHERE database_name = ? AND schema_name = ? ORDER BY sequence_name`,
        [database, schema],
      );
      return result.rows.map((row) => ({
        database,
        schema,
        name: String(row.sequence_name),
      }));
    },
    async listIndexes(database, schema) {
      const result = await read(
        `SELECT index_name, table_name, sql FROM duckdb_indexes() WHERE database_name = ? AND schema_name = ? ORDER BY index_name`,
        [database, schema],
      );
      return result.rows.map((row) => ({
        database,
        schema,
        name: String(row.index_name),
        table: String(row.table_name ?? ""),
        sql: String(row.sql ?? ""),
      }));
    },
    async listMacros(database, schema) {
      const result = await read(
        `SELECT function_name, parameters, macro_definition FROM duckdb_functions() WHERE database_name = ? AND schema_name = ? AND function_type = 'macro' ORDER BY function_name`,
        [database, schema],
      );
      return result.rows.map((row) => ({
        database,
        schema,
        name: String(row.function_name),
        parameters: String(row.parameters ?? ""),
      }));
    },
    async listFunctions(search) {
      const sql = search
        ? `SELECT function_name, function_type, parameters, return_type, description FROM duckdb_functions() WHERE function_name ILIKE ? ORDER BY function_name LIMIT 500`
        : `SELECT function_name, function_type, parameters, return_type, description FROM duckdb_functions() ORDER BY function_name LIMIT 500`;
      const values = search ? [`%${search}%`] : [];
      const result = await read(sql, values);
      return result.rows.map((row) => ({
        name: String(row.function_name),
        type: String(row.function_type ?? ""),
        parameters: String(row.parameters ?? ""),
        returnType: String(row.return_type ?? ""),
        description: String(row.description ?? ""),
      }));
    },
    async listTypes() {
      const result = await read(
        `SELECT type_name, logical_type, type_size FROM duckdb_types() ORDER BY type_name LIMIT 500`,
      );
      return result.rows.map((row) => ({
        name: String(row.type_name),
        logicalType: String(row.logical_type ?? ""),
        size: String(row.type_size ?? ""),
      }));
    },
    async listExtensions() {
      const result = await read(
        `SELECT extension_name, loaded, installed, extension_version, description, install_mode, installed_from, install_path FROM duckdb_extensions() ORDER BY extension_name`,
      );
      return result.rows.map((row) => {
        let sizeBytes: number | undefined;
        if (
          !served &&
          row.installed &&
          typeof row.install_path === "string" &&
          row.install_path.startsWith("/")
        ) {
          try {
            sizeBytes = statSync(row.install_path).size;
          } catch (error) {
            if (
              !error ||
              typeof error !== "object" ||
              !("code" in error) ||
              error.code !== "ENOENT"
            )
              throw error;
          }
        }
        const name = String(row.extension_name);
        const restartRestriction =
          row.install_mode === "STATICALLY_LINKED"
            ? "This built-in extension is part of DuckDB and cannot be unloaded or reloaded."
            : startupExtensions.has(name)
              ? "DuckDB loads this extension at startup; restarting would load it again."
              : config.url || served
                ? "Restart extension actions require a local database connection."
                : undefined;
        return {
          name: String(row.extension_name),
          loaded: Boolean(row.loaded),
          installed: Boolean(row.installed),
          version: String(row.extension_version ?? ""),
          description: String(row.description ?? ""),
          installationMode: String(row.install_mode ?? ""),
          repository: String(row.installed_from ?? ""),
          sizeBytes,
          loadedAt: row.loaded ? loadedAt.get(name) : undefined,
          restartRestriction,
        };
      });
    },
    async restartExtension(name, mode) {
      const rows = (
        await read(
          "SELECT extension_name, loaded, install_mode FROM duckdb_extensions()",
        )
      ).rows;
      const target = rows.find((row) => row.extension_name === name);
      if (!target) throw new Error(`Extension not found: ${name}`);
      if (target.install_mode === "STATICALLY_LINKED")
        throw new Error(
          "This built-in extension cannot be unloaded or reloaded",
        );
      if (startupExtensions.has(name))
        throw new Error(
          "DuckDB loads this extension at startup; restarting would load it again",
        );
      if (config.url || served)
        throw new Error(
          "Restart extension actions require a local database connection",
        );
      if (!target.loaded) throw new Error("The extension is not loaded");
      const restore = rows
        .filter(
          (row) =>
            row.loaded &&
            row.install_mode !== "STATICALLY_LINKED" &&
            (mode === "reload" || row.extension_name !== name),
        )
        .map((row) => String(row.extension_name));
      connection?.closeSync();
      connection = undefined;
      instance?.closeSync();
      instance = undefined;
      loadedAt.clear();
      rowCounts.clear();
      disableAutoload = true;
      try {
        await connect();
        for (const extension of restore) {
          await run(`LOAD ${quote(extension)}`);
          loadedAt.set(extension, new Date().toISOString());
        }
        const final = (
          await read(
            "SELECT loaded FROM duckdb_extensions() WHERE extension_name = ?",
            [name],
          )
        ).rows[0];
        if (Boolean(final?.loaded) !== (mode === "reload"))
          throw new Error(
            "The resulting extension state did not match the requested action",
          );
      } catch (error) {
        throw new Error(
          `The database session restarted, but extension restoration failed: ${error instanceof Error ? error.message : "Unknown error"}`,
        );
      }
    },
    async installExtension(name, repository) {
      const target = repository ? `FROM '${escapeString(repository)}'` : "";
      await run(`INSTALL ${quote(name)}${target}`);
    },
    async loadExtension(name) {
      await run(`LOAD ${quote(name)}`);
      loadedAt.set(name, new Date().toISOString());
    },
    async listSettings(search) {
      const sql = search
        ? `SELECT name, value, description, input_type, scope FROM duckdb_settings() WHERE name ILIKE ? ORDER BY name`
        : `SELECT name, value, description, input_type, scope FROM duckdb_settings() ORDER BY name`;
      const values = search ? [`%${search}%`] : [];
      const result = await read(sql, values);
      return result.rows.map((row) => ({
        name: String(row.name),
        value:
          row.value === null || row.value === undefined
            ? ""
            : String(row.value),
        description: String(row.description ?? ""),
        inputType: String(row.input_type ?? ""),
        scope: String(row.scope ?? ""),
      }));
    },
    async setSetting(name, value) {
      await run(`SET ${quote(name)} = '${escapeString(value)}'`);
    },
    async resetSetting(name) {
      await run(`RESET ${quote(name)}`);
    },
    async listSecrets() {
      const result = await read(
        `SELECT name, type, provider, scope FROM duckdb_secrets() ORDER BY name`,
      );
      return result.rows.map((row) => ({
        name: String(row.name),
        type: String(row.type ?? ""),
        provider: String(row.provider ?? ""),
        scope: String(row.scope ?? ""),
      }));
    },
    async createSecret(input) {
      const parts: string[] = [];
      if (input.keyId) parts.push(`KEY_ID '${escapeString(input.keyId)}'`);
      parts.push(`SECRET '${escapeString(input.secret)}'`);
      if (input.region) parts.push(`REGION '${escapeString(input.region)}'`);
      if (input.endpoint)
        parts.push(`ENDPOINT '${escapeString(input.endpoint)}'`);
      if (input.scope) parts.push(`SCOPE '${escapeString(input.scope)}'`);
      await run(
        `CREATE SECRET ${input.name ? `${quote(input.name)} ` : ""}${secretOptions(input.type, parts)}`,
      );
    },
    async dropSecret(name) {
      await run(`DROP SECRET ${quote(name)}`).catch((error) => {
        throw new Error(
          `DROP SECRET failed: ${error instanceof Error ? error.message : name}`,
        );
      });
    },
    async attach(input) {
      validateAttachSource(input.source);
      const readOnly = input.readOnly ? " (READ_ONLY)" : "";
      await run(
        `ATTACH '${escapeString(input.source)}' AS ${quote(input.alias)}${readOnly}`,
      );
    },
    async detach(database) {
      await run(`DETACH ${quote(database)}`);
    },
    async serveQuack(input) {
      const argumentsSql = ["?"];
      const values: string[] = [input.uri ?? "quack:localhost"];
      if (input.token) {
        argumentsSql.push("token := ?");
        values.push(input.token);
      }
      if (input.allowRemote) argumentsSql.push("allow_other_hostname := true");
      return read(`CALL quack_serve(${argumentsSql.join(", ")})`, values);
    },
    async stopQuack(uri) {
      await run(`CALL quack_stop('${escapeString(uri)}')`);
    },
    async execute(sql, options) {
      if (options?.signal?.aborted) throw new Error("Query aborted");
      // Any statement can change row counts; drop cached counts so the
      // next overview load recounts instead of serving stale numbers.
      rowCounts.clear();
      return read(sql);
    },
    async version() {
      const result = await read(`SELECT version() AS version`);
      return String(result.rows[0]?.version ?? "");
    },
  };
}

/** The bracketed part of `CREATE SECRET`, whose options need commas. */
export function secretOptions(type: string, clauses: readonly string[]) {
  if (!/^[a-z][a-z0-9_]*$/i.test(type)) throw new Error("Invalid secret type");
  return `(${[`TYPE ${type}`, ...clauses].join(", ")})`;
}

function quote(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function escapeString(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "''");
}

function validateConnectionTarget(config: DuckDbConfig): void {
  if (config.method === "quack") {
    validateRemoteUrl(config.uri ?? "quack:localhost", ["quack:"]);
    return;
  }
  if (!config.url) return;
  const methods: Record<string, string[]> = {
    s3: ["s3:", "https:"],
    gcs: ["gcs:", "gs:", "https:"],
    r2: ["r2:", "https:"],
    azure: ["az:", "azure:", "https:"],
  };
  validateRemoteUrl(config.url, methods[config.method ?? "s3"] ?? ["https:"]);
}

function validateAttachSource(source: string): void {
  if (/^quack[:]/i.test(source)) {
    validateRemoteUrl(source, ["quack:"]);
    return;
  }
  if (/^[a-z][a-z\d+.-]*:/i.test(source)) {
    validateRemoteUrl(source, [
      "s3:",
      "gcs:",
      "gs:",
      "r2:",
      "az:",
      "azure:",
      "http:",
      "https:",
    ]);
  }
}

function validateRemoteUrl(value: string, allowedProtocols: string[]): void {
  const protocol = value.match(/^[a-z][a-z\d+.-]*:/i)?.[0].toLowerCase();
  if (!protocol || !allowedProtocols.includes(protocol))
    throw new Error(`Unsupported remote connection scheme: ${value}`);
  if (protocol === "quack:") {
    const host = value
      .replace(/^quack:(?:\/\/)?/i, "")
      .split(":")[0]
      .replace(/^\[/, "");
    if (!host || host === "localhost" || host === "127.0.0.1" || host === "::1")
      return;
    if (
      /^(10\.|127\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(
        host,
      )
    )
      throw new Error(
        "Remote connection to private network addresses is not allowed",
      );
    return;
  }
  if (protocol === "http:" || protocol === "https:") {
    const parsed = new URL(value);
    if (!parsed.hostname || parsed.username || parsed.password)
      throw new Error(
        "Remote URLs must include a hostname and no embedded credentials",
      );
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "::1" ||
      host === "127.0.0.1" ||
      /^(10\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)
    )
      throw new Error(
        "Remote connection to private network addresses is not allowed",
      );
  }
}
