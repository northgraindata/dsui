/** Starting points for the stack picker. Every tool must be offered by it. */
export const stackPresets = [
  { label: "Modern warehouse", tools: ["airflow", "dbt", "snowflake"] },
  { label: "Open-source pipeline", tools: ["dagster", "dbt", "postgresql"] },
  { label: "Lightweight analytics", tools: ["duckdb", "s3", "dbt"] },
];
