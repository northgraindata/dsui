import airflow from "./assets/brands/airflow.svg" with { type: "text" };
import bigquery from "./assets/brands/bigquery.svg" with { type: "text" };
import clickhouse from "./assets/brands/clickhouse.b64" with { type: "text" };
import codeRepositories from "./assets/brands/code-repositories.b64" with {
  type: "text",
};
import dagster from "./assets/brands/dagster.svg" with { type: "text" };
import dataMonitors from "./assets/brands/data-monitors.b64" with {
  type: "text",
};
import databricks from "./assets/brands/databricks.svg" with { type: "text" };
import dbt from "./assets/brands/dbt.b64" with { type: "text" };
import duckdb from "./assets/brands/duckdb.svg" with { type: "text" };
import incidents from "./assets/brands/incidents.b64" with { type: "text" };
import ontology from "./assets/brands/ontology.b64" with { type: "text" };
import postgresql from "./assets/brands/postgresql.svg" with { type: "text" };
import s3 from "./assets/brands/s3.svg" with { type: "text" };
import snowflake from "./assets/brands/snowflake.svg" with { type: "text" };
import timeline from "./assets/brands/timeline.b64" with { type: "text" };
import { img, svgUri } from "./draw";

const vector = (svg: string) => svgUri(svg);
const raster = (data: string) => `data:image/png;base64,${data}`;

/** The tools and plugins a card shows as their logo instead of their name. */
const brands = new Map<string, string>([
  ["airflow", vector(airflow)],
  ["bigquery", vector(bigquery)],
  ["clickhouse", raster(clickhouse)],
  ["code repositories", raster(codeRepositories)],
  ["dagster", vector(dagster)],
  ["data monitors", raster(dataMonitors)],
  ["databricks", vector(databricks)],
  ["dbt", raster(dbt)],
  ["duckdb", vector(duckdb)],
  ["incidents", raster(incidents)],
  ["ontology", raster(ontology)],
  ["postgres", vector(postgresql)],
  ["postgresql", vector(postgresql)],
  ["s3", vector(s3)],
  ["snowflake", vector(snowflake)],
  ["timeline", raster(timeline)],
]);

/**
 * The logo a name starts with, and what is left to write after it:
 * "Snowflake usage" is the Snowflake logo and "usage".
 */
export function brandIn(name: string) {
  const words = name.trim().split(/\s+/);
  for (let count = Math.min(words.length, 2); count > 0; count--) {
    const brand = brands.get(words.slice(0, count).join(" ").toLowerCase());
    if (brand) return { brand, rest: words.slice(count).join(" ") };
  }
  return { brand: undefined, rest: name.trim() };
}

export function mark(logo: string, size: number) {
  return img(logo, size, size, { borderRadius: size / 6 });
}
