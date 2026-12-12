/** The services that have a redesign to compare with their current pages. */

import { redesigns as privateRedesigns } from "@private-prototypes";
import type { ComponentType } from "react";
import * as airflow from "../prototype/airflow/views";
import * as assistant from "../prototype/assistant/views";
import * as bigquery from "../prototype/bigquery/views";
import * as clickhouse from "../prototype/clickhouse/views";
import * as code from "../prototype/code/views";
import * as dagster from "../prototype/dagster/views";
import * as dbt from "../prototype/dbt/views";
import * as dex from "../prototype/dex/views";
import * as duckdb from "../prototype/duckdb/views";
import * as health from "../prototype/health/views";
import * as home from "../prototype/home/views";
import * as monitoring from "../prototype/monitoring/views";
import * as postgresql from "../prototype/postgresql/views";
import * as s3 from "../prototype/s3/views";
import * as snowflake from "../prototype/snowflake/views";
import * as statusPages from "../prototype/status-pages/views";

export interface Redesigned {
  prefix: string;
  Page: ComponentType<{ path: string }>;
  SideNav: ComponentType<{ path: string }>;
  /** The current page that is closest to a redesigned one. */
  currentPageFor: (path: string) => string;
  redesignedPageFor: (pathname: string) => string;
  /**
   * The application's own page rather than a service: it has no sidebar of its
   * own, and its links are application addresses.
   */
  application?: boolean;
}

const pathOf = (path: string) => path.split("?")[0] ?? "/";

const redesigns: Redesigned[] = [
  ...privateRedesigns,
  {
    prefix: "/plugins/ai-agent",
    application: true,
    Page: assistant.Page,
    SideNav: assistant.SideNav,
    currentPageFor: (path) => path,
    redesignedPageFor: (pathname) => pathname,
  },
  {
    prefix: "/plugins/code-repository",
    application: true,
    Page: code.Page,
    SideNav: code.SideNav,
    currentPageFor: (path) => path,
    redesignedPageFor: (pathname) => pathname,
  },
  {
    prefix: "/plugins/status-pages",
    application: true,
    Page: statusPages.Page,
    SideNav: statusPages.SideNav,
    currentPageFor: (path) => path,
    redesignedPageFor: (pathname) => pathname,
  },
  {
    prefix: "/plugins/dex",
    application: true,
    Page: dex.Page,
    SideNav: dex.SideNav,
    currentPageFor: (path) => path,
    redesignedPageFor: (pathname) => pathname,
  },
  {
    prefix: "/plugins/health",
    application: true,
    Page: health.Page,
    SideNav: health.SideNav,
    currentPageFor: (path) => path,
    redesignedPageFor: (pathname) => pathname,
  },
  {
    prefix: "/plugins/monitoring",
    application: true,
    Page: monitoring.Page,
    SideNav: monitoring.SideNav,
    currentPageFor: (path) => path,
    redesignedPageFor: (pathname) => pathname,
  },
  {
    prefix: "/",
    application: true,
    Page: home.Page,
    SideNav: home.SideNav,
    currentPageFor: (path) => path,
    redesignedPageFor: (pathname) => pathname,
  },
  {
    prefix: "/services/airflow",
    Page: airflow.Page,
    SideNav: airflow.SideNav,
    currentPageFor: (path) => {
      const pathname = pathOf(path);
      if (pathname === "/runs") return "/dags";
      if (pathname === "/activity") return "/event-logs";
      return pathname;
    },
    redesignedPageFor: (pathname) => {
      const path = pathname.slice("/services/airflow".length) || "/";
      if (path === "/event-logs") return "/activity";
      const [, section, id, ...rest] = path.split("/");
      // A run or a task opens over its DAG in the redesign.
      if (section === "dags" && id && rest.length) return `/dags/${id}`;
      if (section === "users") return "/";
      return path;
    },
  },
  {
    prefix: "/services/dagster",
    Page: dagster.Page,
    SideNav: dagster.SideNav,
    // The current adapter's ids differ, so only the section carries over.
    currentPageFor: (path) => {
      const section = pathOf(path).split("/")[1] ?? "";
      if (section === "backfills") return "/runs";
      return section === "deployment" ? "/" : `/${section}`;
    },
    redesignedPageFor: (pathname) =>
      pathname.slice("/services/dagster".length) || "/",
  },
  {
    prefix: "/services/dbt",
    Page: dbt.Page,
    SideNav: dbt.SideNav,
    currentPageFor: (path) => {
      const section = pathOf(path).split("/")[1] ?? "";
      if (section === "catalog") return "/models";
      return `/${section}`;
    },
    redesignedPageFor: (pathname) => {
      const path = pathname.slice("/services/dbt".length) || "/";
      const section = path.split("/")[1] ?? "";
      if (section === "models") return "/catalog";
      if (section === "sources") return "/catalog?type=source";
      if (section === "projects") return "/";
      return path;
    },
  },
  {
    prefix: "/services/s3",
    Page: s3.Page,
    SideNav: s3.SideNav,
    currentPageFor: (path) => {
      const [, section, bucket] = pathOf(path).split("/");
      return section === "buckets" && bucket ? `/buckets/${bucket}` : "/";
    },
    redesignedPageFor: (pathname) =>
      pathname.slice("/services/s3".length) || "/",
  },
  {
    prefix: "/services/clickhouse",
    Page: clickhouse.Page,
    SideNav: clickhouse.SideNav,
    currentPageFor: (path) => {
      const [, section = "", id] = pathOf(path).split("/");
      if (section === "tables") {
        const [database, ...name] = (id ?? "").split(".");
        return name.length ? `/data/${database}/${name.join(".")}` : "/data";
      }
      if (section === "sql") return "/query";
      if (section === "queries" || section === "operations") return "/activity";
      return "/";
    },
    redesignedPageFor: (pathname) => {
      const path = pathname.slice("/services/clickhouse".length) || "/";
      const [, section, database, table] = path.split("/");
      if (section === "data")
        return table ? `/catalog/${database}.${table}` : "/catalog";
      if (section === "query") return "/sql";
      if (section === "activity") return "/queries";
      return path;
    },
  },
  {
    prefix: "/services/duckdb",
    Page: duckdb.Page,
    SideNav: duckdb.SideNav,
    currentPageFor: (path) => {
      const [, section = ""] = pathOf(path).split("/");
      if (section === "catalog") return "/data";
      if (section === "sql") return "/query";
      if (section === "queries") return "/activity";
      return section === "extensions" ? "/extensions" : "/";
    },
    redesignedPageFor: (pathname) => {
      const path = pathname.slice("/services/duckdb".length) || "/";
      const [, section, database, schema, , name] = path.split("/");
      if (section === "data")
        return name ? `/catalog/${database}.${schema}.${name}` : "/catalog";
      if (section === "files") return "/catalog";
      if (section === "query") return "/sql";
      if (section === "activity") return "/queries";
      return path;
    },
  },
  {
    prefix: "/services/postgresql",
    Page: postgresql.Page,
    SideNav: postgresql.SideNav,
    currentPageFor: (path) => {
      const [, section = ""] = pathOf(path).split("/");
      if (section === "catalog") return "/data";
      if (section === "sql") return "/query";
      return section === "queries" ? "/activity" : "/";
    },
    redesignedPageFor: (pathname) => {
      const path = pathname.slice("/services/postgresql".length) || "/";
      const [, section, database, schema, name] = path.split("/");
      if (section === "data")
        return name ? `/catalog/${database}.${schema}.${name}` : "/catalog";
      if (section === "query") return "/sql";
      if (section === "activity") return "/queries";
      return path;
    },
  },
  {
    prefix: "/services/snowflake",
    Page: snowflake.Page,
    SideNav: snowflake.SideNav,
    currentPageFor: (path) => {
      const [, section = ""] = pathOf(path).split("/");
      if (section === "catalog") return "/data";
      if (section === "sql") return "/query";
      if (section === "queries") return "/activity";
      if (section === "cost") return "/usage";
      return section === "compute" ? "/warehouses" : "/";
    },
    redesignedPageFor: (pathname) => {
      const path = (
        pathname.slice("/services/snowflake".length) || "/"
      ).replace(/^\/warehouses/, "/compute");
      const [, section, database, schema, name] = path.split("/");
      if (section === "data")
        return name ? `/catalog/${database}.${schema}.${name}` : "/catalog";
      if (section === "query") return "/sql";
      if (section === "activity") return "/queries";
      if (section === "usage") return "/cost";
      return path;
    },
  },
  {
    prefix: "/services/bigquery",
    Page: bigquery.Page,
    SideNav: bigquery.SideNav,
    currentPageFor: (pathname) => {
      const path = pathname.slice("/services/bigquery".length) || "/";
      return /^\/(queries|catalog|pipelines|sql|cost|settings)(\/|$)/.test(path)
        ? path
        : "/";
    },
    redesignedPageFor: (pathname) =>
      pathname.slice("/services/bigquery".length) || "/",
  },
];

export const redesignFor = (pathname: string) =>
  redesigns.find(
    ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
