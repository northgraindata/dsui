/** The services that have a redesign to compare with their current pages. */
import type { ComponentType } from "react";
import * as airflow from "../prototype/airflow/views";
import * as clickhouse from "../prototype/clickhouse/views";
import * as dagster from "../prototype/dagster/views";
import * as dbt from "../prototype/dbt/views";
import * as s3 from "../prototype/s3/views";
import * as shaper from "../prototype/shaper/views";

export interface Redesigned {
  prefix: string;
  Page: ComponentType<{ path: string }>;
  SideNav: ComponentType<{ path: string }>;
  /** The current page that is closest to a redesigned one. */
  currentPageFor: (path: string) => string;
  redesignedPageFor: (pathname: string) => string;
}

const pathOf = (path: string) => path.split("?")[0] ?? "/";

const redesigns: Redesigned[] = [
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
        return table ? `/tables/${database}.${table}` : "/tables";
      if (section === "query") return "/sql";
      if (section === "activity") return "/queries";
      return path;
    },
  },
  {
    prefix: "/services/shaper",
    Page: shaper.Page,
    SideNav: shaper.SideNav,
    // The current adapter's ids differ, so only the section carries over.
    currentPageFor: (path) =>
      `/${pathOf(path).split("/")[1] ?? ""}`.replace(/^\/(users|keys)$/, "/"),
    redesignedPageFor: (pathname) =>
      pathname.slice("/services/shaper".length) || "/",
  },
];

export const redesignFor = (pathname: string) =>
  redesigns.find(
    ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
