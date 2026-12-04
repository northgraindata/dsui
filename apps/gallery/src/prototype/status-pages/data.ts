/* Invented pages and notices, shaped like the plugin's contract. */
import airflow from "../../../../site/public/assets/logos/airflow.svg";
import clickhouse from "../../../../site/public/assets/logos/clickhouse.png";
import dbt from "../../../../site/public/assets/logos/dbt.png";
import duckdb from "../../../../site/public/assets/logos/duckdb.svg";
import postgresql from "../../../../site/public/assets/logos/postgresql.svg";
import s3 from "../../../../site/public/assets/logos/s3.svg";
import snowflake from "../../../../site/public/assets/logos/snowflake.svg";
import { seeded } from "../shared/format";
import { ago } from "../shared/time";

export type PagesState = "incident" | "calm" | "none";
export type Status =
  | "operational"
  | "maintenance"
  | "degraded"
  | "partial-outage"
  | "major-outage"
  | "unknown";
export type Stage = "investigating" | "identified" | "monitoring" | "resolved";

const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
const wanted = stored("dsui-prototype-status-state");
export const state: PagesState =
  wanted === "calm" || wanted === "none" ? wanted : "incident";
const broken = state === "incident";

export const BASE = "/plugins/status-pages";
export const LIST = `${BASE}/overview`;
export const pagePath = (slug: string) => `${BASE}/pages/${slug}`;

export const statusNames: Record<Status, string> = {
  operational: "Operational",
  maintenance: "Under maintenance",
  degraded: "Degraded performance",
  "partial-outage": "Partial outage",
  "major-outage": "Major outage",
  unknown: "No data yet",
};
export const stageNames: Record<Stage, string> = {
  investigating: "Investigating",
  identified: "Identified",
  monitoring: "Monitoring",
  resolved: "Resolved",
};

export interface Component {
  id: string;
  name: string;
  description: string;
  services: string[];
  status: Status;
  availability: number | null;
}

export interface Notice {
  id: string;
  title: string;
  impact: Status;
  stage: Stage;
  components: string[];
  createdAt: Date;
  resolvedAt: Date | null;
  updates: {
    id: number;
    at: Date;
    stage: Stage;
    message: string;
    author: string;
  }[];
}

export interface StatusPage {
  slug: string;
  name: string;
  description: string;
  updatedAt: Date;
  components: Component[];
  notices: Notice[];
}

const component = (
  id: string,
  name: string,
  description: string,
  services: string[],
  status: Status = "operational",
  availability = 99.98,
): Component => ({ id, name, description, services, status, availability });

const resolved = (
  id: string,
  title: string,
  minutes: number,
  lasted: number,
  impact: Status,
  components: string[],
): Notice => ({
  id,
  title,
  impact,
  stage: "resolved",
  components,
  createdAt: ago(minutes),
  resolvedAt: ago(minutes - lasted),
  updates: [
    {
      id: 2,
      at: ago(minutes - lasted),
      stage: "resolved",
      message: "Back to normal.",
      author: "Anna",
    },
    {
      id: 1,
      at: ago(minutes),
      stage: "investigating",
      message: title,
      author: "Anna",
    },
  ],
});

export const pages: StatusPage[] =
  state === "none"
    ? []
    : [
        {
          slug: "analytics",
          name: "Analytics platform",
          description: "Dashboards and reports for the whole company",
          updatedAt: ago(8),
          components: [
            component(
              "dashboards",
              "Revenue dashboards",
              "What finance opens every morning",
              ["Orders database", "Airflow"],
              broken ? "partial-outage" : "operational",
              broken ? 97.4 : 99.99,
            ),
            component(
              "reports",
              "Finance reporting",
              "Month-end exports",
              ["Analytics dbt"],
              broken ? "degraded" : "operational",
              broken ? 99.1 : 100,
            ),
            component("warehouse", "Warehouse", "Queries from analysts", [
              "Snowflake",
              "Events warehouse",
              "Orders database",
              "Data lake",
              "Scratch DuckDB",
            ]),
            component("ingest", "Data ingestion", "Events from the product", [
              "Data lake",
            ]),
          ],
          notices: [
            ...(broken
              ? [
                  {
                    id: "n-1",
                    title: "Dashboards show yesterday's numbers",
                    impact: "partial-outage" as Status,
                    stage: "identified" as Stage,
                    components: ["dashboards", "reports"],
                    createdAt: ago(46),
                    resolvedAt: null,
                    updates: [
                      {
                        id: 2,
                        at: ago(8),
                        stage: "identified" as Stage,
                        message:
                          "The scheduler stopped. We are restarting it and will backfill this morning's runs.",
                        author: "Anna",
                      },
                      {
                        id: 1,
                        at: ago(46),
                        stage: "investigating" as Stage,
                        message:
                          "Today's data has not arrived. We are looking.",
                        author: "Marek",
                      },
                    ],
                  },
                ]
              : []),
            resolved(
              "n-2",
              "Slow queries during a backfill",
              60 * 52,
              90,
              "degraded",
              ["warehouse"],
            ),
            resolved(
              "n-3",
              "Planned warehouse upgrade",
              60 * 190,
              60,
              "maintenance",
              ["warehouse"],
            ),
          ],
        },
        {
          slug: "product-data",
          name: "Product data",
          description: "What the application reads in real time",
          updatedAt: ago(60 * 30),
          components: [
            component(
              "api",
              "Recommendations API",
              "Served from the events warehouse",
              ["Events warehouse"],
            ),
            component("search", "Search index", "Rebuilt hourly", ["Airflow"]),
          ],
          notices: [],
        },
        {
          slug: "internal-tools",
          name: "Internal tools",
          description: "For the data team",
          updatedAt: ago(60 * 24 * 6),
          components: [
            component(
              "scratch",
              "Scratch databases",
              "Ad hoc work",
              ["Scratch DuckDB"],
              "operational",
              100,
            ),
          ],
          notices: [],
        },
      ];

export const pageBySlug = new Map(pages.map((page) => [page.slug, page]));

const severity: Status[] = [
  "major-outage",
  "partial-outage",
  "degraded",
  "maintenance",
  "operational",
  "unknown",
];
export const overall = (page: StatusPage): Status =>
  severity.find((status) =>
    page.components.some((item) => item.status === status),
  ) ?? "unknown";
export const active = (page: StatusPage) =>
  page.notices.filter((notice) => notice.stage !== "resolved");

/* Each service carries its adapter's icon, as the plugin's services do. */
export const services = [
  { name: "Orders database", adapter: "PostgreSQL", icon: postgresql },
  { name: "Analytics dbt", adapter: "dbt", icon: dbt },
  { name: "Events warehouse", adapter: "ClickHouse", icon: clickhouse },
  { name: "Airflow", adapter: "Airflow", icon: airflow },
  { name: "Data lake", adapter: "S3", icon: s3 },
  { name: "Snowflake", adapter: "Snowflake", icon: snowflake },
  { name: "Scratch DuckDB", adapter: "DuckDB", icon: duckdb },
];

/** Ninety days for one component, oldest first. */
export function days(item: Component) {
  const random = seeded(item.id);
  return Array.from({ length: 90 }, (_, index) => {
    const today = index === 89;
    const blip = !today && random() > 0.968;
    const status: Status = today
      ? item.status
      : blip
        ? random() > 0.5
          ? "degraded"
          : "partial-outage"
        : "operational";
    return { id: `${item.id}-${index}`, at: ago((89 - index) * 1440), status };
  });
}
