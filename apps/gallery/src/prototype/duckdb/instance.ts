/*
 * Invented instance facts, shaped like `pragma_database_size`,
 * `duckdb_memory()`, `duckdb_temporary_files()`, `duckdb_extensions()`,
 * `duckdb_settings()` and `duckdb_secrets()`.
 */
import { ago } from "../shared/time";
import { broken, connection } from "./access";

const GiB = 1024 ** 3;
const MiB = 1024 ** 2;

export interface Database {
  name: string;
  /** On the machine that runs DuckDB; none for memory. */
  path?: string;
  size: number;
  free: number;
  wal: number;
  readOnly: boolean;
}

export const databases: Database[] = {
  file: [
    {
      name: "warehouse",
      path: "/data/warehouse.duckdb",
      size: 38.4 * GiB,
      free: 2.1 * GiB,
      wal: 212 * MiB,
      readOnly: false,
    },
    {
      name: "reference",
      path: "/data/reference.duckdb",
      size: 1.2 * GiB,
      free: 0,
      wal: 0,
      readOnly: true,
    },
  ],
  memory: [],
  quack: [
    {
      name: "analytics",
      path: "/srv/duckdb/analytics.duckdb",
      size: 64.2 * GiB,
      free: 5.4 * GiB,
      wal: 88 * MiB,
      readOnly: false,
    },
  ],
}[connection];

export const memory = {
  limit: 12.7 * GiB,
  byTag: (
    [
      ["Base tables", connection === "memory" ? 38 * MiB : 3.9 * GiB],
      ["Hash tables", connection !== "memory" && broken ? 4.8 * GiB : 6 * MiB],
      ["Order by", connection !== "memory" && broken ? 1.6 * GiB : 0],
      ["Parquet reader", (connection === "memory" ? 2 : 96) * MiB],
      ["Metadata", (connection === "memory" ? 1 : 44) * MiB],
    ] as [string, number][]
  ).filter(([, used]) => used > 0),
};
export const memoryUsed = memory.byTag.reduce((sum, [, used]) => sum + used, 0);

export const temporaryFiles =
  broken && connection !== "memory"
    ? [
        { path: ".tmp/duckdb_temp_storage_DEFAULT-0.tmp", size: 2.4 * GiB },
        { path: ".tmp/duckdb_temp_storage_S256K-0.tmp", size: 768 * MiB },
      ]
    : [];
export const spilled = temporaryFiles.reduce((sum, file) => sum + file.size, 0);

export interface Extension {
  name: string;
  description: string;
  loaded: boolean;
  installed: boolean;
  version: string;
  mode: string;
  from: string;
}

/** Names and descriptions as `duckdb_extensions()` lists them in 1.5.5. */
const listed: [string, string][] = [
  ["autocomplete", "Adds support for autocomplete in the shell"],
  ["avro", "Adds support for reading Avro files"],
  ["aws", "Provides features that depend on the AWS SDK"],
  ["azure", "Adds a filesystem abstraction for Azure blob storage to DuckDB"],
  ["core_functions", "Core function library"],
  ["delta", "Adds support for Delta Lake"],
  ["ducklake", "Adds support for DuckLake, SQL as a Lakehouse Format"],
  ["encodings", "All unicode encodings to UTF-8"],
  ["excel", "Adds support for Excel-like format strings"],
  ["fts", "Adds support for Full-Text Search Indexes"],
  [
    "httpfs",
    "Adds support for reading and writing files over a HTTP(S) connection",
  ],
  ["iceberg", "Adds support for Apache Iceberg"],
  ["icu", "Adds support for time zones and collations using the ICU library"],
  ["inet", "Adds support for IP-related data types and functions"],
  ["json", "Adds support for JSON operations"],
  ["lance", "Adds support for querying Lance datasets"],
  ["motherduck", "Enables motherduck integration with the system"],
  ["mysql_scanner", "Adds support for connecting to a MySQL database"],
  ["odbc_scanner", "Adds support for connecting to remote databases over ODBC"],
  ["parquet", "Adds support for reading and writing parquet files"],
  ["postgres_scanner", "Adds support for connecting to a Postgres database"],
  ["quack", "The DuckDB 'Quack' Client/Server Protocol"],
  [
    "spatial",
    "Geospatial extension that adds support for working with spatial data and functions",
  ],
  [
    "sqlite_scanner",
    "Adds support for reading and writing SQLite database files",
  ],
  ["tpcds", "Adds TPC-DS data generation and query support"],
  ["tpch", "Adds TPC-H data generation and query support"],
  ["ui", "Adds local UI for DuckDB"],
  ["unity_catalog", "Adds support for connecting to Unity Catalog"],
  [
    "vortex",
    "Adds support for reading and writing files using the Vortex file format",
  ],
  ["vss", "Adds indexing support to accelerate Vector Similarity Search"],
];

const builtIn = ["core_functions", "parquet", "json", "icu"];
const loadedNames = [
  ...builtIn,
  "autocomplete",
  "httpfs",
  ...(connection === "quack" ? ["quack"] : []),
  ...(connection === "file" ? ["postgres_scanner"] : []),
];
const installedNames = [
  ...loadedNames,
  "aws",
  "excel",
  "spatial",
  "delta",
  "iceberg",
];

export const extensions: Extension[] = listed
  .map(([name, description]) => {
    const installed = installedNames.includes(name);
    const linked = builtIn.includes(name);
    return {
      name,
      description,
      installed,
      loaded: loadedNames.includes(name),
      version: installed ? (linked ? "v1.5.5" : "a1b2c3d") : "",
      mode: linked ? "Built in" : installed ? "From a repository" : "",
      from: installed && !linked ? "core" : "",
    };
  })
  .sort(
    (a, b) =>
      Number(b.loaded) - Number(a.loaded) ||
      Number(b.installed) - Number(a.installed) ||
      a.name.localeCompare(b.name),
  );

export const settings = (
  [
    ["TimeZone", "Europe/Warsaw", "LOCAL", "The current time zone"],
    ["access_mode", "automatic", "GLOBAL", "Access mode of the database"],
    [
      "default_order",
      "ASCENDING",
      "GLOBAL",
      "The order type used when none is specified",
    ],
    ["enable_progress_bar", "false", "LOCAL", "Enables the progress bar"],
    [
      "external_threads",
      "1",
      "GLOBAL",
      "The number of external threads that work on DuckDB tasks",
    ],
    [
      "max_temp_directory_size",
      "90% of available disk space",
      "GLOBAL",
      "The maximum amount of data stored inside the temp directory",
    ],
    ["memory_limit", "12.7 GiB", "GLOBAL", "The maximum memory of the system"],
    [
      "preserve_insertion_order",
      "true",
      "GLOBAL",
      "Whether to preserve insertion order",
    ],
    [
      "temp_directory",
      ".tmp",
      "GLOBAL",
      "The directory to which temporary files are written",
    ],
    [
      "threads",
      "8",
      "GLOBAL",
      "The number of total threads used by the system",
    ],
  ] as [string, string, string, string][]
).map(([name, value, scope, description]) => ({
  name,
  value,
  scope,
  description,
}));

export const secrets =
  connection === "memory"
    ? []
    : [
        {
          name: "analytics_s3",
          type: "s3",
          provider: "config",
          scope: "s3://acme-analytics/",
          created: ago(1440 * 30),
        },
        {
          name: "exports_gcs",
          type: "gcs",
          provider: "config",
          scope: "gcs://, gs://",
          created: ago(1440 * 4),
        },
        {
          name: "crm_postgres",
          type: "postgres",
          provider: "config",
          scope: "",
          created: ago(1440 * 90),
        },
      ];
