import type { ClickHouseClient } from "./client.js";

const quote = (id: string) => `\`${id.replaceAll("`", "``")}\``;
const str = (val: string) => `'${val.replaceAll("'", "\\'")}'`;

export function createClickHouseQueries(client: ClickHouseClient) {
  const rows = async (sql: string) => (await client.execute(sql)).rows;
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
      const [procRows, memRows, diskRows] = await Promise.all([
        tryOptional(
          () =>
            rows(`
              SELECT
                count() AS count,
                max(elapsed) AS longestSeconds
              FROM system.processes
              WHERE query NOT LIKE '%system.processes%'
            `),
          [],
        ),
        tryOptional(
          () =>
            rows(`
              SELECT
                (SELECT value FROM system.asynchronous_metrics WHERE metric = 'OSMemoryTotal' LIMIT 1) AS total,
                (SELECT value FROM system.metrics WHERE metric = 'MemoryTracking' LIMIT 1) AS used
            `),
          [],
        ),
        tryOptional(
          () =>
            rows(`
              SELECT name, total_space, free_space, type, path
              FROM system.disks
              ORDER BY name
            `),
          [],
        ),
      ]);

      const proc = procRows[0] ?? {};
      const mem = memRows[0] ?? {};
      const memTotal = Number(mem.total ?? 0);
      const memUsed = Number(mem.used ?? 0);
      return {
        runningCount: Number(proc.count ?? 0),
        longestSeconds: Number(proc.longestSeconds ?? 0),
        memoryUsed: memUsed,
        memoryTotal: memTotal,
        disks: diskRows.map((d) => ({
          name: String(d.name ?? "default"),
          total: Number(d.total_space ?? 0),
          free: Number(d.free_space ?? 0),
          type: String(d.type ?? "local"),
          path: String(d.path ?? ""),
        })),
      };
    },

    async listProcesses() {
      const resultRows = await tryOptional(
        () =>
          rows(`
            SELECT
              query_id,
              user,
              query,
              elapsed,
              read_rows,
              read_bytes,
              memory_usage,
              formatDateTime(now() - toIntervalMillisecond(toUInt64(elapsed * 1000)), '%Y-%m-%dT%H:%i:%S.000Z', 'UTC') AS started_at
            FROM system.processes
            WHERE query NOT LIKE '%system.processes%'
            ORDER BY elapsed DESC
            LIMIT 200
          `),
        [],
      );
      return resultRows.map((r) => ({
        queryId: String(r.query_id ?? ""),
        user: String(r.user ?? ""),
        query: String(r.query ?? ""),
        elapsedMs: Number(r.elapsed ?? 0) * 1000,
        startedAt: String(r.started_at ?? ""),
        readRows: Number(r.read_rows ?? 0),
        readBytes: Number(r.read_bytes ?? 0),
        memoryBytes: Number(r.memory_usage ?? 0),
      }));
    },

    async listQueryPatterns() {
      const resultRows = await tryOptional(
        () =>
          rows(`
            SELECT
              toString(normalized_query_hash) AS hash,
              any(query) AS sample,
              any(user) AS user,
              any(query_kind) AS kind,
              count() AS runs,
              quantile(0.5)(query_duration_ms) AS p50,
              quantile(0.95)(query_duration_ms) AS p95,
              sum(read_bytes) AS total_read_bytes,
              max(memory_usage) AS peak_memory
            FROM system.query_log
            WHERE type = 'QueryFinish'
              AND event_time >= now() - INTERVAL 24 HOUR
              AND query NOT LIKE '%system.%'
            GROUP BY normalized_query_hash
            ORDER BY runs * p50 DESC
            LIMIT 100
          `),
        [],
      );
      return resultRows.map((r) => ({
        hash: String(r.hash ?? ""),
        sample: String(r.sample ?? ""),
        user: String(r.user ?? ""),
        kind: String(r.kind ?? "Select"),
        runs: Number(r.runs ?? 0),
        p50: Number(r.p50 ?? 0),
        p95: Number(r.p95 ?? 0),
        totalReadBytes: Number(r.total_read_bytes ?? 0),
        peakMemory: Number(r.peak_memory ?? 0),
      }));
    },

    async listExecutions() {
      const resultRows = await tryOptional(
        () =>
          rows(`
            SELECT
              query_id,
              toString(normalized_query_hash) AS pattern_hash,
              type,
              user,
              query_kind,
              query,
              query_duration_ms,
              read_rows,
              read_bytes,
              result_rows,
              memory_usage,
              exception_code,
              exception,
              formatDateTime(event_time, '%Y-%m-%dT%H:%i:%S.000Z', 'UTC') AS at
            FROM system.query_log
            WHERE type IN ('QueryFinish', 'ExceptionWhileProcessing', 'ExceptionBeforeStart')
              AND event_time >= now() - INTERVAL 24 HOUR
              AND query NOT LIKE '%system.%'
            ORDER BY event_time DESC
            LIMIT 200
          `),
        [],
      );
      return resultRows.map((r) => ({
        id: String(r.query_id ?? ""),
        patternHash: String(r.pattern_hash ?? ""),
        type: String(r.type ?? "QueryFinish"),
        user: String(r.user ?? ""),
        kind: String(r.query_kind ?? "Select"),
        query: String(r.query ?? ""),
        durationMs: Number(r.query_duration_ms ?? 0),
        readRows: Number(r.read_rows ?? 0),
        readBytes: Number(r.read_bytes ?? 0),
        resultRows: Number(r.result_rows ?? 0),
        memoryBytes: Number(r.memory_usage ?? 0),
        exceptionCode: Number(r.exception_code ?? 0),
        exception: String(r.exception ?? ""),
        at: String(r.at ?? ""),
      }));
    },

    async listCatalogTables() {
      const [tables, parts] = await Promise.all([
        rows(`
          SELECT
            database,
            name,
            engine,
            total_rows,
            total_bytes,
            sorting_key,
            partition_key,
            comment,
            create_table_query
          FROM system.tables
          WHERE database NOT IN ('system', 'INFORMATION_SCHEMA', 'information_schema')
          ORDER BY total_bytes DESC NULLS LAST, database, name
        `),
        tryOptional(
          () =>
            rows(`
              SELECT
                database,
                table,
                count() AS part_count,
                sum(data_compressed_bytes) AS compressed,
                sum(data_uncompressed_bytes) AS uncompressed
              FROM system.parts
              WHERE active
              GROUP BY database, table
            `),
          [],
        ),
      ]);

      const partMap = new Map(
        parts.map((p) => [`${p.database}.${p.table}`, p]),
      );

      return tables.map((t) => {
        const database = String(t.database ?? "");
        const name = String(t.name ?? "");
        const engine = String(t.engine ?? "");
        const key = `${database}.${name}`;
        const p = partMap.get(key);
        const kind =
          engine === "View"
            ? "view"
            : engine === "MaterializedView"
              ? "materialized-view"
              : engine === "Dictionary"
                ? "dictionary"
                : "table";
        const compressed = Number(p?.compressed ?? t.total_bytes ?? 0);
        const uncompressed = Number(p?.uncompressed ?? 0);
        return {
          key,
          database,
          name,
          engine,
          kind,
          rows: t.total_rows != null ? Number(t.total_rows) : null,
          compressed,
          uncompressed,
          parts: p ? Number(p.part_count ?? 0) : null,
          sortingKey: String(t.sorting_key ?? ""),
          partitionKey: String(t.partition_key ?? ""),
          comment: String(t.comment ?? ""),
          ddl: String(t.create_table_query ?? ""),
        };
      });
    },

    async getTableColumns(database: string, table: string) {
      const resultRows = await rows(`
        SELECT
          name,
          type,
          is_in_partition_key,
          is_in_sorting_key,
          compression_codec,
          data_compressed_bytes,
          data_uncompressed_bytes
        FROM system.columns
        WHERE database = ${str(database)} AND table = ${str(table)}
        ORDER BY position
      `);
      return resultRows.map((r) => ({
        name: String(r.name ?? ""),
        type: String(r.type ?? ""),
        isPartition: Number(r.is_in_partition_key ?? 0) === 1,
        isSorting: Number(r.is_in_sorting_key ?? 0) === 1,
        codec: String(r.compression_codec ?? ""),
        compressed: Number(r.data_compressed_bytes ?? 0),
        uncompressed: Number(r.data_uncompressed_bytes ?? 0),
      }));
    },

    async getTablePartitions(database: string, table: string) {
      return tryOptional(async () => {
        const resultRows = await rows(`
            SELECT
              partition,
              count() AS parts,
              sum(rows) AS rows,
              sum(data_compressed_bytes) AS compressed,
              sum(data_uncompressed_bytes) AS uncompressed,
              max(modification_time) AS modified
            FROM system.parts
            WHERE database = ${str(database)} AND table = ${str(table)} AND active
            GROUP BY partition
            ORDER BY partition DESC
            LIMIT 100
          `);
        return resultRows.map((r) => ({
          partition: String(r.partition ?? ""),
          parts: Number(r.parts ?? 0),
          rows: Number(r.rows ?? 0),
          compressed: Number(r.compressed ?? 0),
          uncompressed: Number(r.uncompressed ?? 0),
          modified: String(r.modified ?? ""),
        }));
      }, []);
    },

    async previewTable(database: string, table: string, limit = 100) {
      return client.execute(
        `SELECT * FROM ${quote(database)}.${quote(table)} LIMIT ${limit}`,
      );
    },

    async listMutations() {
      return tryOptional(async () => {
        const resultRows = await rows(`
            SELECT
              database,
              table,
              mutation_id,
              command,
              formatDateTime(create_time, '%Y-%m-%dT%H:%i:%S.000Z', 'UTC') AS created,
              parts_to_do,
              is_done,
              latest_fail_reason,
              latest_fail_time
            FROM system.mutations
            ORDER BY is_done ASC, create_time DESC
            LIMIT 100
          `);
        return resultRows.map((r) => ({
          id: String(r.mutation_id ?? ""),
          database: String(r.database ?? ""),
          table: String(r.table ?? ""),
          command: String(r.command ?? ""),
          created: String(r.created ?? ""),
          partsLeft: Number(r.parts_to_do ?? 0),
          done: Number(r.is_done ?? 0) === 1,
          failReason: String(r.latest_fail_reason ?? ""),
        }));
      }, []);
    },

    async listMerges() {
      return tryOptional(async () => {
        const resultRows = await rows(`
            SELECT
              database,
              table,
              result_part_name,
              length(source_part_names) AS parts,
              progress,
              elapsed,
              total_size_bytes_compressed,
              memory_usage,
              is_mutation,
              formatDateTime(now() - toIntervalMillisecond(toUInt64(elapsed * 1000)), '%Y-%m-%dT%H:%i:%S.000Z', 'UTC') AS started_at
            FROM system.merges
            ORDER BY elapsed DESC
            LIMIT 50
          `);
        return resultRows.map((r) => ({
          database: String(r.database ?? ""),
          table: String(r.table ?? ""),
          part: String(r.result_part_name ?? ""),
          parts: Number(r.parts ?? 0),
          progress: Number(r.progress ?? 0),
          elapsedMs: Number(r.elapsed ?? 0) * 1000,
          startedAt: String(r.started_at ?? ""),
          size: Number(r.total_size_bytes_compressed ?? 0),
          memory: Number(r.memory_usage ?? 0),
          isMutation: Number(r.is_mutation ?? 0) === 1,
        }));
      }, []);
    },

    async listClusterAndReplicas() {
      const [clusters, replicas] = await Promise.all([
        tryOptional(
          () =>
            rows(`
              SELECT cluster, shard_num, host_name, port, is_local, errors_count
              FROM system.clusters
              ORDER BY cluster, shard_num, replica_num
            `),
          [],
        ),
        tryOptional(
          () =>
            rows(`
              SELECT
                database,
                table,
                is_leader,
                is_readonly,
                active_replicas,
                total_replicas,
                absolute_delay,
                queue_size
              FROM system.replicas
              ORDER BY absolute_delay DESC, database, table
            `),
          [],
        ),
      ]);
      return {
        clusters: clusters.map((c) => ({
          cluster: String(c.cluster ?? "default"),
          shard: Number(c.shard_num ?? 1),
          host: String(c.host_name ?? ""),
          port: Number(c.port ?? 9000),
          local: Number(c.is_local ?? 0) === 1,
          errors: Number(c.errors_count ?? 0),
        })),
        replicas: replicas.map((r) => ({
          database: String(r.database ?? ""),
          table: String(r.table ?? ""),
          leader: Number(r.is_leader ?? 0) === 1,
          readonly: Number(r.is_readonly ?? 0) === 1,
          active: Number(r.active_replicas ?? 0),
          total: Number(r.total_replicas ?? 0),
          delaySeconds: Number(r.absolute_delay ?? 0),
          queueSize: Number(r.queue_size ?? 0),
        })),
      };
    },

    async listBackupsAndDetached() {
      const [backups, detached] = await Promise.all([
        tryOptional(
          () =>
            rows(`
              SELECT id, name, status, total_size, start_time, error
              FROM system.backups
              ORDER BY start_time DESC
              LIMIT 20
            `),
          [],
        ),
        tryOptional(
          () =>
            rows(`
              SELECT database, table, name, reason, bytes_on_disk
              FROM system.detached_parts
              LIMIT 50
            `),
          [],
        ),
      ]);
      return {
        backups: backups.map((b) => ({
          id: String(b.id ?? ""),
          name: String(b.name ?? ""),
          status: String(b.status ?? ""),
          size: Number(b.total_size ?? 0),
          error: String(b.error ?? ""),
        })),
        detached: detached.map((d) => ({
          database: String(d.database ?? ""),
          table: String(d.table ?? ""),
          name: String(d.name ?? ""),
          reason: String(d.reason ?? ""),
          bytes: Number(d.bytes_on_disk ?? 0),
        })),
      };
    },

    async listAccess() {
      const [users, roles] = await Promise.all([
        tryOptional(
          () =>
            rows(`
              SELECT name, auth_type, host_ip, storage, default_roles_list
              FROM system.users
              ORDER BY name
            `),
          [],
        ),
        tryOptional(
          () =>
            rows(`
              SELECT name, storage
              FROM system.roles
              ORDER BY name
            `),
          [],
        ),
      ]);
      return {
        users: users.map((u) => ({
          name: String(u.name ?? ""),
          auth: String(u.auth_type ?? ""),
          hosts: Array.isArray(u.host_ip)
            ? u.host_ip.join(", ") || "Anywhere"
            : String(u.host_ip ?? "Anywhere"),
          storage: String(u.storage ?? ""),
          roles: Array.isArray(u.default_roles_list)
            ? u.default_roles_list.map(String)
            : [],
        })),
        roles: roles.map((r) => ({
          name: String(r.name ?? ""),
          storage: String(r.storage ?? ""),
        })),
      };
    },

    async listSettings() {
      const result = await client.execute(
        `
        SELECT name, value, changed, description, type
        FROM system.settings
        ORDER BY changed DESC, name
        LIMIT 5000
      `,
        { maxRows: 5000 },
      );
      const resultRows = result.rows;
      return resultRows.map((r) => ({
        name: String(r.name ?? ""),
        value: String(r.value ?? ""),
        changed: Number(r.changed ?? 0) === 1,
        description: String(r.description ?? ""),
        type: String(r.type ?? ""),
      }));
    },
  };
}
