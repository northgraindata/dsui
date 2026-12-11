/*
 * What the account costs, from SNOWFLAKE.ACCOUNT_USAGE (data lags by hours).
 * These views are the only source of money here; table data is never read.
 * A query still needs a warehouse, so a consumer should ask a few times a day,
 * not continuously.
 */
import type {
  CostFinding,
  CostRange,
  CostRecord,
  CostUsage,
  CostWorkload,
} from "@northgraindata/dsui-adapter-sdk";
import { explainSnowflakeError } from "./errors.js";

type Binds = readonly (string | number | boolean | null)[];
type Run = (
  sql: string,
  maxRows: number,
  binds?: Binds,
) => Promise<Record<string, unknown>[]>;

export interface IdleWarehouse {
  name: string;
  size: string | null;
  autoSuspend: number | null;
}

export interface CostQueries {
  costUsage(range: CostRange): Promise<CostUsage>;
  costWorkloads(input: {
    range: CostRange;
    limit: number;
  }): Promise<CostWorkload[]>;
  costFindings(warehouses: readonly IdleWarehouse[]): Promise<CostFinding[]>;
}

/* US list prices of the Enterprise edition; a contract usually differs. */
const CREDIT_PRICE = 3;
const TB_MONTH_PRICE = 23;
const TB = 1024 ** 4;
const IDLE_WINDOW_DAYS = 30;
const WANTED_AUTO_SUSPEND = 60;
const GRANT = "GRANT IMPORTED PRIVILEGES ON DATABASE SNOWFLAKE TO ROLE <role>";

const UNITS = [
  { id: "credit", label: "credits", listPrice: CREDIT_PRICE },
  {
    id: "tb-day",
    label: "TB-days",
    listPrice: Math.round((TB_MONTH_PRICE / 30.4) * 10_000) / 10_000,
  },
];

const num = (value: unknown) => Math.max(0, Number(value ?? 0));
const round = (value: number) => Math.round(value * 10_000) / 10_000;

/* A role without the grant sees the views as missing or forbidden. */
const isMissingGrant = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return ["002003", "003001"].includes(String(code).padStart(6, "0"));
};

const title = (service: string) =>
  service
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

export function createCostQueries(run: Run): CostQueries {
  const read = async (sql: string, maxRows: number, binds?: Binds) => {
    try {
      return await run(sql, maxRows, binds);
    } catch (error) {
      if (isMissingGrant(error)) throw error;
      throw new Error(explainSnowflakeError(error));
    }
  };

  async function warehouseCredits({ from, to }: CostRange) {
    return read(
      `SELECT TO_CHAR(CONVERT_TIMEZONE('UTC', START_TIME), 'YYYY-MM-DD') AS "day", WAREHOUSE_NAME AS "resource", SUM(CREDITS_USED_COMPUTE) AS "credits" FROM SNOWFLAKE.ACCOUNT_USAGE.WAREHOUSE_METERING_HISTORY WHERE CONVERT_TIMEZONE('UTC', START_TIME)::DATE BETWEEN ? AND ? GROUP BY 1, 2`,
      40_000,
      [from, to],
    );
  }

  return {
    async costUsage(range) {
      try {
        const [warehouses, services, storage] = await Promise.all([
          warehouseCredits(range),
          read(
            `SELECT TO_CHAR(USAGE_DATE, 'YYYY-MM-DD') AS "day", SERVICE_TYPE AS "service", SUM(CREDITS_BILLED) AS "credits" FROM SNOWFLAKE.ACCOUNT_USAGE.METERING_DAILY_HISTORY WHERE USAGE_DATE BETWEEN ? AND ? GROUP BY 1, 2`,
            10_000,
            [range.from, range.to],
          ),
          read(
            `SELECT TO_CHAR(USAGE_DATE, 'YYYY-MM-DD') AS "day", DATABASE_NAME AS "resource", SUM(AVERAGE_DATABASE_BYTES + AVERAGE_FAILSAFE_BYTES) AS "bytes" FROM SNOWFLAKE.ACCOUNT_USAGE.DATABASE_STORAGE_USAGE_HISTORY WHERE USAGE_DATE BETWEEN ? AND ? GROUP BY 1, 2`,
            40_000,
            [range.from, range.to],
          ),
        ]);
        const records: CostRecord[] = [];
        const credits = (
          day: string,
          resource: string,
          category: string,
          quantity: number,
        ) => {
          if (quantity > 0)
            records.push({
              day,
              resource,
              category,
              unit: "credit",
              quantity: round(quantity),
            });
        };
        const computeByDay = new Map<string, number>();
        for (const row of warehouses) {
          const day = String(row.day);
          computeByDay.set(
            day,
            (computeByDay.get(day) ?? 0) + num(row.credits),
          );
          credits(day, String(row.resource), "compute", num(row.credits));
        }
        for (const row of services) {
          const day = String(row.day);
          const service = String(row.service);
          // The warehouse line also carries cloud services, already net of the
          // free daily allowance; what is above compute is that share.
          if (service === "WAREHOUSE_METERING")
            credits(
              day,
              "Cloud services",
              "compute",
              num(row.credits) - (computeByDay.get(day) ?? 0),
            );
          else credits(day, title(service), "compute", num(row.credits));
        }
        for (const row of storage)
          if (num(row.bytes) > 0)
            records.push({
              day: String(row.day),
              resource: String(row.resource),
              category: "storage",
              unit: "tb-day",
              quantity: round(num(row.bytes) / TB),
            });
        return { status: "ok", units: UNITS, records };
      } catch (error) {
        if (!isMissingGrant(error)) throw error;
        return {
          status: "not-configured",
          missing: ["Access to SNOWFLAKE.ACCOUNT_USAGE"],
          hint: `Ask an administrator to run: ${GRANT}.`,
        };
      }
    },

    async costWorkloads({ range, limit }) {
      const rows = await read(
        `WITH metered AS (SELECT WAREHOUSE_NAME, SUM(CREDITS_USED_COMPUTE) AS credits FROM SNOWFLAKE.ACCOUNT_USAGE.WAREHOUSE_METERING_HISTORY WHERE CONVERT_TIMEZONE('UTC', START_TIME)::DATE BETWEEN ? AND ? GROUP BY 1), attributed AS (SELECT a.WAREHOUSE_NAME, a.QUERY_PARAMETERIZED_HASH AS hash, ANY_VALUE(a.QUERY_ID) AS query_id, ANY_VALUE(a.USER_NAME) AS user_name, ANY_VALUE(a.QUERY_TAG) AS query_tag, COUNT(*) AS runs, SUM(a.CREDITS_ATTRIBUTED_COMPUTE) AS credits FROM SNOWFLAKE.ACCOUNT_USAGE.QUERY_ATTRIBUTION_HISTORY a WHERE CONVERT_TIMEZONE('UTC', a.START_TIME)::DATE BETWEEN ? AND ? GROUP BY 1, 2 ORDER BY credits DESC LIMIT ?) SELECT attributed.hash AS "id", attributed.WAREHOUSE_NAME AS "resource", LEFT(q.QUERY_TEXT, 300) AS "name", attributed.user_name AS "user", attributed.query_tag AS "tag", attributed.runs AS "runs", attributed.credits / NULLIF(metered.credits, 0) AS "share" FROM attributed JOIN metered USING (WAREHOUSE_NAME) LEFT JOIN SNOWFLAKE.ACCOUNT_USAGE.QUERY_HISTORY q ON q.QUERY_ID = attributed.query_id ORDER BY attributed.credits DESC`,
        limit,
        [range.from, range.to, range.from, range.to, limit],
      );
      return rows.map((row) => ({
        id: `${String(row.resource)}:${String(row.id)}`,
        name: String(row.name ?? row.id),
        resource: String(row.resource),
        share: Math.min(1, num(row.share)),
        runs: Math.trunc(num(row.runs)),
        ...(row.user ? { owner: String(row.user) } : {}),
        ...(row.tag ? { tags: { query_tag: String(row.tag) } } : {}),
      }));
    },

    async costFindings(warehouses) {
      const rows = await read(
        `SELECT WAREHOUSE_NAME AS "name", SUM(CREDITS_USED_COMPUTE) AS "used", SUM(CREDITS_ATTRIBUTED_COMPUTE_QUERIES) AS "queries" FROM SNOWFLAKE.ACCOUNT_USAGE.WAREHOUSE_METERING_HISTORY WHERE START_TIME >= DATEADD('day', -${IDLE_WINDOW_DAYS}, CURRENT_TIMESTAMP()) GROUP BY 1`,
        10_000,
      );
      const metered = new Map(rows.map((row) => [String(row.name), row]));
      return warehouses.flatMap((warehouse): CostFinding[] => {
        const row = metered.get(warehouse.name);
        const used = num(row?.used);
        const idle = Math.max(0, used - num(row?.queries));
        const wait = warehouse.autoSuspend;
        // Zero and null both mean the warehouse never suspends itself.
        const never = !wait;
        if (!never && wait <= WANTED_AUTO_SUSPEND) return [];
        // Idle time shrinks roughly with the wait; without a wait it is all idle.
        const saved = idle * (never ? 0.9 : 1 - WANTED_AUTO_SUSPEND / wait);
        if (saved < 1) return [];
        return [
          {
            id: `auto-suspend:${warehouse.name}`,
            title: `Suspend ${warehouse.name} after ${WANTED_AUTO_SUSPEND} seconds`,
            resource: warehouse.name,
            detail:
              "Estimated from credits billed while no query ran. A warehouse that resumes very often saves less.",
            evidence: [
              {
                label: "Auto-suspend now",
                value: never ? "never" : `${wait} s`,
              },
              {
                label: "Idle share of billed compute",
                value: `${Math.round((idle / used) * 100)}%`,
              },
              { label: "Window", value: `${IDLE_WINDOW_DAYS} days` },
            ],
            saving: { unit: "credit", quantity: round(saved) },
            effort: "action",
            action: {
              id: "set-warehouse-auto-suspend",
              label: `Set auto-suspend to ${WANTED_AUTO_SUSPEND} s`,
              input: {
                warehouse: warehouse.name,
                seconds: WANTED_AUTO_SUSPEND,
              },
            },
          },
        ];
      });
    },
  };
}
