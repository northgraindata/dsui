/** Generated from first-party adapter and plugin package manifests. */

export const OFFICIAL_ADAPTERS = [
  "airflow",
  "clickhouse",
  "dagster",
  "dbt",
  "duckdb",
  "postgresql",
  "s3",
  "snowflake",
] as const;

export const OFFICIAL_PLUGINS = [
  "ai-agent",
  "code-repository",
  "dbt-doctor",
  "dex",
  "health",
  "monitoring",
  "secrets",
  "status-pages",
] as const;

export const OFFICIAL_PRO_PLUGINS = [
  "ai-diagnostics-pro",
  "auth-pro",
  "notifications-pro",
] as const;
