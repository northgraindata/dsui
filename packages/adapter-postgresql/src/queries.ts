import type postgres from "postgres";

export interface PgSessionRow {
  pid: number;
  database: string;
  user: string;
  application: string;
  client: string;
  state: string;
  waitEventType: string | null;
  waitEvent: string | null;
  blockedBy: number[];
  transactionStart: string | null;
  queryStart: string | null;
  runningMs: number;
  transactionMs: number;
  query: string;
}

export interface PgStatementRow {
  id: string;
  query: string;
  calls: number;
  rows: number;
  totalMs: number;
  meanMs: number;
  cacheHit: number;
  tempBlksWritten: number;
}

export interface PgCatalogObject {
  key: string;
  database: string;
  schema: string;
  name: string;
  kind:
    | "table"
    | "partitioned"
    | "view"
    | "matview"
    | "foreign"
    | "sequence"
    | "function";
  owner: string;
  rows: number | null;
  size: number | null;
  indexCount: number;
  invalidIndexes: number;
  deadRows: number | null;
  liveRows: number | null;
  lastVacuum: string | null;
  lastAnalyze: string | null;
  definition: string;
}

export interface PgObjectColumn {
  name: string;
  type: string;
  nullable: boolean;
  primary: boolean;
  avgWidth: number | null;
  storage: string;
  examples: string[];
}

export interface PgObjectIndex {
  name: string;
  primary: boolean;
  valid: boolean;
  size: number;
  scans: number;
  definition: string;
}

export interface PgObjectConstraint {
  name: string;
  type: string;
  definition: string;
}

export interface PgReplicaRow {
  name: string;
  client: string;
  state: string;
  sync: string;
  behind: number;
  replayMs: number;
}

export interface PgSlotRow {
  name: string;
  type: string;
  active: boolean;
  retained: number;
  status: string;
}

export interface PgArchiverStats {
  archived: number;
  lastArchived: string | null;
  failed: number;
  lastFailedWal: string | null;
  lastFailed: string | null;
}

export interface PgDatabaseRow {
  name: string;
  owner: string;
  size: number;
  connections: number;
  encoding: string;
}

export interface PgRoleRow {
  name: string;
  login: boolean;
  attributes: string[];
  member: string[];
  limit: number;
}

export interface PgExtensionRow {
  name: string;
  description: string;
  installed: string | null;
  defaultVersion: string;
}

export interface PgSettingRow {
  name: string;
  value: string;
  unit: string;
  category: string;
  description: string;
  context: string;
  source: string;
  pendingRestart: boolean;
}

const RELKIND_MAP: Record<string, PgCatalogObject["kind"]> = {
  r: "table",
  p: "partitioned",
  v: "view",
  m: "matview",
  f: "foreign",
  S: "sequence",
};

const STORAGE_MAP: Record<string, string> = {
  p: "plain",
  e: "external",
  x: "extended",
  m: "main",
};

const CONSTRAINT_TYPE_MAP: Record<string, string> = {
  p: "Primary key",
  f: "Foreign key",
  u: "Unique",
  c: "Check",
  x: "Exclusion",
};

export function createPostgreSQLQueries(sql: postgres.Sql) {
  const tryOptional = async <T>(
    run: () => Promise<T>,
    fallback: T,
  ): Promise<T> => {
    try {
      return await run();
    } catch {
      return fallback;
    }
  };

  return {
    async serverMetrics() {
      const [conn] = await sql<
        { connections: number; maxConnections: number; cacheHit: number }[]
      >`
        SELECT
          (SELECT count(*)::integer FROM pg_stat_activity) AS connections,
          current_setting('max_connections')::integer AS "maxConnections",
          coalesce((
            SELECT sum(blks_hit)::double precision / nullif(sum(blks_hit + blks_read), 0)
            FROM pg_stat_database
          ), 1.0) AS "cacheHit"
      `;
      const [disk] = await sql<{ size: string; count: number }[]>`
        SELECT
          coalesce(sum(pg_database_size(datname)), 0)::text AS size,
          count(*)::integer AS count
        FROM pg_database
        WHERE datistemplate = false
      `;
      return {
        connections: conn?.connections ?? 0,
        maxConnections: conn?.maxConnections ?? 100,
        cacheHit: conn?.cacheHit ?? 1,
        diskBytes: Number(disk?.size ?? 0),
        databaseCount: disk?.count ?? 1,
      };
    },

    async listSessions(): Promise<PgSessionRow[]> {
      const rows = await sql<
        {
          pid: number;
          database: string | null;
          user: string | null;
          application: string | null;
          client: string | null;
          state: string | null;
          waitEventType: string | null;
          waitEvent: string | null;
          blockedBy: number[] | null;
          transactionStart: string | null;
          queryStart: string | null;
          runningMs: number | null;
          transactionMs: number | null;
          query: string | null;
        }[]
      >`
        SELECT
          a.pid::integer AS pid,
          a.datname AS database,
          a.usename AS "user",
          coalesce(nullif(a.application_name, ''), 'client') AS application,
          coalesce(host(a.client_addr), 'local') AS client,
          coalesce(a.state, 'idle') AS state,
          a.wait_event_type AS "waitEventType",
          a.wait_event AS "waitEvent",
          pg_blocking_pids(a.pid)::integer[] AS "blockedBy",
          to_char(a.xact_start AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "transactionStart",
          to_char(a.query_start AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "queryStart",
          CASE
            WHEN coalesce(a.state, 'idle') = 'idle'
              THEN greatest(0, coalesce(extract(epoch FROM (a.state_change - a.query_start)) * 1000, 0))::double precision
            ELSE greatest(0, coalesce(extract(epoch FROM (clock_timestamp() - a.query_start)) * 1000, 0))::double precision
          END AS "runningMs",
          coalesce(extract(epoch FROM (clock_timestamp() - a.xact_start)) * 1000, 0)::double precision AS "transactionMs",
          coalesce(a.query, '') AS query
        FROM pg_stat_activity a
        WHERE a.pid <> pg_backend_pid()
          AND a.datname IS NOT NULL
          AND a.query NOT ILIKE '%pg_stat_activity%'
          AND a.query NOT ILIKE '%pg_stat_statements%'
        ORDER BY
          (cardinality(pg_blocking_pids(a.pid)) > 0) DESC,
          (a.state = 'active') DESC,
          a.query_start ASC NULLS LAST
        LIMIT 200
      `;
      return rows.map((row) => ({
        pid: row.pid,
        database: row.database ?? "",
        user: row.user ?? "",
        application: row.application ?? "client",
        client: row.client ?? "local",
        state: row.state ?? "idle",
        waitEventType: row.waitEventType,
        waitEvent: row.waitEvent,
        blockedBy: row.blockedBy ?? [],
        transactionStart: row.transactionStart,
        queryStart: row.queryStart,
        runningMs: Math.max(0, row.runningMs ?? 0),
        transactionMs: Math.max(0, row.transactionMs ?? 0),
        query: row.query ?? "",
      }));
    },

    async listStatements(): Promise<{
      available: boolean;
      items: PgStatementRow[];
    }> {
      return tryOptional<{ available: boolean; items: PgStatementRow[] }>(
        async () => {
          const rows = await sql<
            {
              id: string;
              query: string;
              calls: string;
              rows: string;
              totalMs: number;
              meanMs: number;
              cacheHit: number;
              tempBlksWritten: string;
            }[]
          >`
            SELECT
              queryid::text AS id,
              query,
              calls::text AS calls,
              rows::text AS rows,
              total_exec_time::double precision AS "totalMs",
              mean_exec_time::double precision AS "meanMs",
              coalesce(
                shared_blks_hit::double precision / nullif(shared_blks_hit + shared_blks_read, 0),
                1.0
              ) AS "cacheHit",
              temp_blks_written::text AS "tempBlksWritten"
            FROM pg_stat_statements
            WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
            ORDER BY total_exec_time DESC
            LIMIT 100
          `;
          return {
            available: true,
            items: rows.map((r) => ({
              id: r.id,
              query: r.query,
              calls: Number(r.calls),
              rows: Number(r.rows),
              totalMs: r.totalMs,
              meanMs: r.meanMs,
              cacheHit: r.cacheHit,
              tempBlksWritten: Number(r.tempBlksWritten),
            })),
          };
        },
        { available: false, items: [] },
      );
    },

    async listCatalogObjects(): Promise<PgCatalogObject[]> {
      const [dbRow] = await sql<{ db: string }[]>`
        SELECT current_database() AS db
      `;
      const database = dbRow?.db ?? "postgres";
      const relRows = await sql<
        {
          schema: string;
          name: string;
          relkind: string;
          owner: string;
          rows: number | null;
          size: string | null;
          indexCount: number;
          invalidIndexes: number;
          deadRows: string | null;
          liveRows: string | null;
          lastVacuum: string | null;
          lastAnalyze: string | null;
        }[]
      >`
        SELECT
          n.nspname AS schema,
          c.relname AS name,
          c.relkind::text AS relkind,
          pg_get_userbyid(c.relowner) AS owner,
          CASE
            WHEN c.relkind IN ('r', 'p', 'm') THEN greatest(c.reltuples, 0)::double precision
            ELSE NULL
          END AS rows,
          CASE
            WHEN c.relkind IN ('r', 'p', 'm') THEN pg_total_relation_size(c.oid)::text
            ELSE NULL
          END AS size,
          coalesce((SELECT count(*)::integer FROM pg_index i WHERE i.indrelid = c.oid), 0) AS "indexCount",
          coalesce((SELECT count(*)::integer FROM pg_index i WHERE i.indrelid = c.oid AND NOT i.indisvalid), 0) AS "invalidIndexes",
          s.n_dead_tup::text AS "deadRows",
          s.n_live_tup::text AS "liveRows",
          greatest(s.last_vacuum, s.last_autovacuum)::text AS "lastVacuum",
          greatest(s.last_analyze, s.last_autoanalyze)::text AS "lastAnalyze"
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
        WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
          AND n.nspname NOT LIKE 'pg_toast%'
          AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
          AND NOT c.relispartition
        ORDER BY n.nspname, c.relname
      `;

      const fnRows = await tryOptional(
        async () => [
          ...(await sql<{ schema: string; name: string; owner: string }[]>`
            SELECT
              n.nspname AS schema,
              p.proname AS name,
              pg_get_userbyid(p.proowner) AS owner
            FROM pg_proc p
            JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
              AND p.prokind IN ('f', 'p')
            ORDER BY n.nspname, p.proname
            LIMIT 200
          `),
        ],
        [],
      );

      const relObjects: PgCatalogObject[] = relRows.map((row) => {
        const kind = RELKIND_MAP[row.relkind] ?? "table";
        return {
          key: `${database}.${row.schema}.${kind}.${row.name}`,
          database,
          schema: row.schema,
          name: row.name,
          kind,
          owner: row.owner,
          rows: row.rows,
          size: row.size === null ? null : Number(row.size),
          indexCount: row.indexCount,
          invalidIndexes: row.invalidIndexes,
          deadRows: row.deadRows === null ? null : Number(row.deadRows),
          liveRows: row.liveRows === null ? null : Number(row.liveRows),
          lastVacuum: row.lastVacuum,
          lastAnalyze: row.lastAnalyze,
          definition: "",
        };
      });

      const fnObjects: PgCatalogObject[] = fnRows.map((row) => ({
        key: `${database}.${row.schema}.function.${row.name}`,
        database,
        schema: row.schema,
        name: row.name,
        kind: "function",
        owner: row.owner,
        rows: null,
        size: null,
        indexCount: 0,
        invalidIndexes: 0,
        deadRows: null,
        liveRows: null,
        lastVacuum: null,
        lastAnalyze: null,
        definition: "",
      }));

      return [...relObjects, ...fnObjects];
    },

    async getObjectColumns(
      schema: string,
      name: string,
    ): Promise<PgObjectColumn[]> {
      const cols = await sql<
        {
          name: string;
          type: string;
          nullable: boolean;
          primary: boolean;
          storage: string;
        }[]
      >`
        SELECT
          a.attname AS name,
          format_type(a.atttypid, a.atttypmod) AS type,
          NOT a.attnotnull AS nullable,
          exists(
            SELECT 1 FROM pg_index i
            WHERE i.indrelid = c.oid AND i.indisprimary AND a.attnum = ANY(i.indkey)
          ) AS primary,
          a.attstorage::text AS storage
        FROM pg_attribute a
        JOIN pg_class c ON c.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ${schema}
          AND c.relname = ${name}
          AND a.attnum > 0
          AND NOT a.attisdropped
        ORDER BY a.attnum
      `;

      const stats = await tryOptional(
        async () => [
          ...(await sql<
            {
              attname: string;
              avg_width: number;
              most_common_vals: string | null;
            }[]
          >`
            SELECT attname, avg_width, most_common_vals::text
            FROM pg_stats
            WHERE schemaname = ${schema} AND tablename = ${name}
          `),
        ],
        [],
      );
      const statMap = new Map(stats.map((s) => [s.attname, s]));

      return cols.map((col) => {
        const st = statMap.get(col.name);
        const rawVals = st?.most_common_vals
          ?.replace(/^\{|\}$/g, "")
          .split(",")
          .filter(Boolean)
          .slice(0, 3);
        return {
          name: col.name,
          type: col.type,
          nullable: col.nullable,
          primary: col.primary,
          avgWidth: st?.avg_width ?? null,
          storage: STORAGE_MAP[col.storage] ?? "extended",
          examples: rawVals ?? [],
        };
      });
    },

    async getObjectIndexes(
      schema: string,
      name: string,
    ): Promise<PgObjectIndex[]> {
      const rows = await sql<
        {
          name: string;
          primary: boolean;
          valid: boolean;
          size: string;
          scans: string;
          definition: string;
        }[]
      >`
        SELECT
          ic.relname AS name,
          ix.indisprimary AS primary,
          ix.indisvalid AS valid,
          pg_relation_size(ic.oid)::text AS size,
          coalesce(st.idx_scan, 0)::text AS scans,
          pg_get_indexdef(ix.indexrelid) AS definition
        FROM pg_index ix
        JOIN pg_class tc ON tc.oid = ix.indrelid
        JOIN pg_namespace n ON n.oid = tc.relnamespace
        JOIN pg_class ic ON ic.oid = ix.indexrelid
        LEFT JOIN pg_stat_user_indexes st ON st.indexrelid = ix.indexrelid
        WHERE n.nspname = ${schema} AND tc.relname = ${name}
        ORDER BY ix.indisprimary DESC, ic.relname
      `;
      return rows.map((r) => ({
        name: r.name,
        primary: r.primary,
        valid: r.valid,
        size: Number(r.size),
        scans: Number(r.scans),
        definition: r.definition,
      }));
    },

    async getObjectConstraints(
      schema: string,
      name: string,
    ): Promise<PgObjectConstraint[]> {
      const rows = await sql<
        { name: string; contype: string; definition: string }[]
      >`
        SELECT
          con.conname AS name,
          con.contype::text AS contype,
          pg_get_constraintdef(con.oid, true) AS definition
        FROM pg_constraint con
        JOIN pg_class tc ON tc.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = tc.relnamespace
        WHERE n.nspname = ${schema} AND tc.relname = ${name}
        ORDER BY con.contype, con.conname
      `;
      return rows.map((r) => ({
        name: r.name,
        type: CONSTRAINT_TYPE_MAP[r.contype] ?? r.contype,
        definition: r.definition,
      }));
    },

    async getObjectDefinition(
      schema: string,
      kind: PgCatalogObject["kind"],
      name: string,
    ): Promise<string> {
      if (kind === "view" || kind === "matview") {
        const [row] = await sql<{ def: string }[]>`
          SELECT pg_get_viewdef(c.oid, true) AS def
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = ${schema} AND c.relname = ${name}
        `;
        const prefix =
          kind === "matview" ? "CREATE MATERIALIZED VIEW" : "CREATE VIEW";
        return `${prefix} ${schema}.${name} AS\n${row?.def ?? ""}`;
      }
      if (kind === "function") {
        const [row] = await sql<{ def: string }[]>`
          SELECT pg_get_functiondef(p.oid) AS def
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = ${schema} AND p.proname = ${name}
          LIMIT 1
        `;
        return row?.def ?? "";
      }
      if (kind === "sequence") {
        const [row] = await sql<
          {
            start_value: string;
            increment_by: string;
            min_value: string;
            max_value: string;
          }[]
        >`
          SELECT start_value::text, increment_by::text, min_value::text, max_value::text
          FROM pg_sequences
          WHERE schemaname = ${schema} AND sequencename = ${name}
        `;
        return row
          ? `CREATE SEQUENCE ${schema}.${name}\n  INCREMENT BY ${row.increment_by}\n  MINVALUE ${row.min_value}\n  MAXVALUE ${row.max_value}\n  START WITH ${row.start_value};`
          : `CREATE SEQUENCE ${schema}.${name};`;
      }
      const cols = await sql<
        { name: string; type: string; nullable: boolean }[]
      >`
        SELECT
          a.attname AS name,
          format_type(a.atttypid, a.atttypmod) AS type,
          NOT a.attnotnull AS nullable
        FROM pg_attribute a
        JOIN pg_class c ON c.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ${schema} AND c.relname = ${name}
          AND a.attnum > 0 AND NOT a.attisdropped
        ORDER BY a.attnum
      `;
      const lines = cols.map(
        (c) => `  ${c.name} ${c.type}${c.nullable ? "" : " NOT NULL"}`,
      );
      return `CREATE TABLE ${schema}.${name} (\n${lines.join(",\n")}\n);`;
    },

    async getSequenceDetails(schema: string, name: string) {
      const [row] = await sql<
        {
          last_value: string | null;
          start_value: string;
          increment_by: string;
        }[]
      >`
        SELECT last_value::text, start_value::text, increment_by::text
        FROM pg_sequences
        WHERE schemaname = ${schema} AND sequencename = ${name}
      `;
      return [
        {
          label: "Last value",
          value:
            row?.last_value != null
              ? Number(row.last_value).toLocaleString("en-US")
              : "Not used",
        },
        { label: "Starts at", value: row?.start_value ?? "1" },
        { label: "Step", value: row?.increment_by ?? "1" },
      ];
    },

    async listReplication(): Promise<{
      replicas: PgReplicaRow[];
      slots: PgSlotRow[];
      archiver: PgArchiverStats;
    }> {
      const replicas = await tryOptional(async () => {
        const rows = await sql<
          {
            name: string | null;
            client: string | null;
            state: string | null;
            sync: string | null;
            behind: string | null;
            replayMs: number | null;
          }[]
        >`
            SELECT
              coalesce(nullif(application_name, ''), 'standby') AS name,
              coalesce(host(client_addr), 'unknown') AS client,
              coalesce(state, 'unknown') AS state,
              coalesce(sync_state, 'async') AS sync,
              coalesce(pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn), 0)::text AS behind,
              coalesce(extract(epoch FROM replay_lag) * 1000, 0)::double precision AS "replayMs"
            FROM pg_stat_replication
          `;
        return rows.map((r) => ({
          name: r.name ?? "standby",
          client: r.client ?? "unknown",
          state: r.state ?? "unknown",
          sync: r.sync ?? "async",
          behind: Number(r.behind ?? 0),
          replayMs: r.replayMs ?? 0,
        }));
      }, []);

      const slots = await tryOptional(async () => {
        const rows = await sql<
          {
            name: string;
            type: string;
            active: boolean;
            retained: string | null;
            status: string | null;
          }[]
        >`
            SELECT
              slot_name AS name,
              slot_type AS type,
              active,
              coalesce(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn), 0)::text AS retained,
              coalesce(wal_status, 'reserved') AS status
            FROM pg_replication_slots
            ORDER BY slot_name
          `;
        return rows.map((r) => ({
          name: r.name,
          type: r.type,
          active: r.active,
          retained: Number(r.retained ?? 0),
          status: r.status ?? "reserved",
        }));
      }, []);

      const archiver = await tryOptional(
        async () => {
          const [row] = await sql<
            {
              archived: string;
              lastArchived: string | null;
              failed: string;
              lastFailedWal: string | null;
              lastFailed: string | null;
            }[]
          >`
            SELECT
              archived_count::text AS archived,
              last_archived_time::text AS "lastArchived",
              failed_count::text AS failed,
              last_failed_wal AS "lastFailedWal",
              last_failed_time::text AS "lastFailed"
            FROM pg_stat_archiver
          `;
          return {
            archived: Number(row?.archived ?? 0),
            lastArchived: row?.lastArchived ?? null,
            failed: Number(row?.failed ?? 0),
            lastFailedWal: row?.lastFailedWal ?? null,
            lastFailed: row?.lastFailed ?? null,
          };
        },
        {
          archived: 0,
          lastArchived: null,
          failed: 0,
          lastFailedWal: null,
          lastFailed: null,
        },
      );

      return { replicas, slots, archiver };
    },

    async listStorage() {
      const dbRows = await sql<
        {
          name: string;
          owner: string;
          size: string;
          connections: number;
          encoding: string;
        }[]
      >`
        SELECT
          d.datname AS name,
          pg_get_userbyid(d.datdba) AS owner,
          pg_database_size(d.datname)::text AS size,
          (SELECT count(*)::integer FROM pg_stat_activity a WHERE a.datname = d.datname) AS connections,
          pg_encoding_to_char(d.encoding) AS encoding
        FROM pg_database d
        WHERE d.datistemplate = false
        ORDER BY pg_database_size(d.datname) DESC
      `;

      const walBytes = await tryOptional(async () => {
        const [row] = await sql<{ wal: string }[]>`
          SELECT coalesce(sum(size), 0)::text AS wal FROM pg_ls_waldir()
        `;
        return Number(row?.wal ?? 0);
      }, null);

      const unusedIndexes = await tryOptional(async () => {
        const rows = await sql<
          { name: string; schema: string; table: string; size: string }[]
        >`
            SELECT
              ic.relname AS name,
              n.nspname AS schema,
              tc.relname AS table,
              pg_relation_size(ic.oid)::text AS size
            FROM pg_index ix
            JOIN pg_class tc ON tc.oid = ix.indrelid
            JOIN pg_namespace n ON n.oid = tc.relnamespace
            JOIN pg_class ic ON ic.oid = ix.indexrelid
            LEFT JOIN pg_stat_user_indexes st ON st.indexrelid = ix.indexrelid
            WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
              AND ix.indisvalid
              AND NOT ix.indisprimary
              AND coalesce(st.idx_scan, 0) = 0
            ORDER BY pg_relation_size(ic.oid) DESC
            LIMIT 8
          `;
        return rows.map((r) => ({
          name: r.name,
          schema: r.schema,
          table: r.table,
          size: Number(r.size),
        }));
      }, []);

      return {
        databases: dbRows.map((d) => ({
          name: d.name,
          owner: d.owner,
          size: Number(d.size),
          connections: d.connections,
          encoding: d.encoding,
        })),
        walBytes,
        unusedIndexes,
      };
    },

    async listRoles(): Promise<PgRoleRow[]> {
      const rows = await sql<
        {
          name: string;
          login: boolean;
          super: boolean;
          createdb: boolean;
          createrole: boolean;
          replication: boolean;
          bypassrls: boolean;
          limit: number;
          member: string[] | null;
        }[]
      >`
        SELECT
          r.rolname AS name,
          r.rolcanlogin AS login,
          r.rolsuper AS super,
          r.rolcreatedb AS createdb,
          r.rolcreaterole AS createrole,
          r.rolreplication AS replication,
          r.rolbypassrls AS bypassrls,
          r.rolconnlimit::integer AS "limit",
          array(
            SELECT m_role.rolname
            FROM pg_auth_members m
            JOIN pg_roles m_role ON m_role.oid = m.roleid
            WHERE m.member = r.oid
            ORDER BY m_role.rolname
          ) AS member
        FROM pg_roles r
        WHERE r.rolname NOT LIKE 'pg_%'
        ORDER BY r.rolcanlogin DESC, r.rolname
      `;
      return rows.map((r) => {
        const attrs = [
          r.super ? "Superuser" : null,
          r.createdb ? "Create DB" : null,
          r.createrole ? "Create role" : null,
          r.replication ? "Replication" : null,
          r.bypassrls ? "Bypass RLS" : null,
        ].filter((a): a is string => a !== null);
        return {
          name: r.name,
          login: r.login,
          attributes: attrs,
          member: r.member ?? [],
          limit: r.limit,
        };
      });
    },

    async listExtensions(): Promise<PgExtensionRow[]> {
      const rows = await sql<
        {
          name: string;
          description: string | null;
          installed: string | null;
          defaultVersion: string;
        }[]
      >`
        SELECT
          name,
          comment AS description,
          installed_version AS installed,
          default_version AS "defaultVersion"
        FROM pg_available_extensions
        ORDER BY (installed_version IS NOT NULL) DESC, name
      `;
      return rows.map((r) => ({
        name: r.name,
        description: r.description ?? "",
        installed: r.installed,
        defaultVersion: r.defaultVersion,
      }));
    },

    async listSettings(): Promise<PgSettingRow[]> {
      const rows = await sql<
        {
          name: string;
          value: string;
          unit: string | null;
          category: string;
          description: string | null;
          context: string;
          source: string;
          pendingRestart: boolean;
        }[]
      >`
        SELECT
          name,
          setting AS value,
          unit,
          category,
          short_desc AS description,
          context,
          source,
          pending_restart AS "pendingRestart"
        FROM pg_settings
        ORDER BY name
      `;
      return rows.map((r) => ({
        name: r.name,
        value: r.value,
        unit: r.unit ?? "",
        category: r.category,
        description: r.description ?? "",
        context: r.context,
        source: r.source,
        pendingRestart: r.pendingRestart,
      }));
    },

    async terminateSession(pid: number): Promise<boolean> {
      const [row] = await sql<{ terminated: boolean }[]>`
        SELECT pg_terminate_backend(${pid}) AS terminated
      `;
      return row?.terminated ?? false;
    },

    async vacuumTable(schema: string, name: string): Promise<void> {
      await sql.unsafe(
        `VACUUM (ANALYZE) "${schema.replaceAll('"', '""')}"."${name.replaceAll('"', '""')}"`,
      );
    },

    async analyzeTable(schema: string, name: string): Promise<void> {
      await sql.unsafe(
        `ANALYZE "${schema.replaceAll('"', '""')}"."${name.replaceAll('"', '""')}"`,
      );
    },

    async reindexIndex(schema: string, name: string): Promise<void> {
      await sql.unsafe(
        `REINDEX INDEX CONCURRENTLY "${schema.replaceAll('"', '""')}"."${name.replaceAll('"', '""')}"`,
      );
    },

    async dropSlot(name: string): Promise<void> {
      await sql`SELECT pg_drop_replication_slot(${name})`;
    },

    async createExtension(name: string): Promise<void> {
      await sql.unsafe(
        `CREATE EXTENSION IF NOT EXISTS "${name.replaceAll('"', '""')}"`,
      );
    },

    async dropExtension(name: string): Promise<void> {
      await sql.unsafe(
        `DROP EXTENSION IF EXISTS "${name.replaceAll('"', '""')}"`,
      );
    },

    async setSetting(name: string, value: string): Promise<void> {
      await sql.unsafe(
        `ALTER SYSTEM SET "${name.replaceAll('"', '""')}" = '${value.replaceAll("'", "''")}'`,
      );
      await sql`SELECT pg_reload_conf()`;
    },

    async resetSetting(name: string): Promise<void> {
      await sql.unsafe(`ALTER SYSTEM RESET "${name.replaceAll('"', '""')}"`);
      await sql`SELECT pg_reload_conf()`;
    },

    async summarizeTable(schema: string, name: string) {
      const cols = await sql<{ name: string }[]>`
        SELECT a.attname AS name
        FROM pg_attribute a
        JOIN pg_class c ON c.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ${schema} AND c.relname = ${name}
          AND a.attnum > 0 AND NOT a.attisdropped
        ORDER BY a.attnum
      `;
      const qTable = `"${schema.replaceAll('"', '""')}"."${name.replaceAll('"', '""')}"`;
      const rows = await Promise.all(
        cols.map(async (col) => {
          const qCol = `"${col.name.replaceAll('"', '""')}"`;
          const [res] = await sql.unsafe<
            {
              min_val: string | null;
              max_val: string | null;
              distinct_cnt: string;
              null_pct: string;
            }[]
          >(
            `SELECT
              min(${qCol})::text AS min_val,
              max(${qCol})::text AS max_val,
              count(DISTINCT ${qCol})::text AS distinct_cnt,
              coalesce(round((count(*) - count(${qCol}))::numeric * 100 / nullif(count(*), 0), 2), 0)::text AS null_pct
            FROM ${qTable}`,
          );
          return {
            column_name: col.name,
            min: res?.min_val ?? "—",
            max: res?.max_val ?? "—",
            approx_unique: res?.distinct_cnt ?? "0",
            null_percentage: res?.null_pct ?? "0",
          };
        }),
      );
      return {
        columns: [
          "column_name",
          "min",
          "max",
          "approx_unique",
          "null_percentage",
        ],
        rows,
      };
    },
  };
}
