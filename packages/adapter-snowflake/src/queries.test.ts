import { describe, expect, it } from "bun:test";
import { createAccountQueries } from "./account-queries.js";
import { createPipelineQueries } from "./pipeline-queries.js";

describe("createPipelineQueries", () => {
  it("maps copy history and falls back to empty array on permission error", async () => {
    const okQueries = createPipelineQueries(
      async () => [
        {
          at: "2026-12-01T10:00:00Z",
          file: "orders.parquet",
          db: "RAW",
          schema: "STRIPE",
          table: "CHARGES",
          pipe: "RAW.STRIPE.CHARGES_PIPE",
          status: "Loaded",
          rows: 420,
          error: null,
        },
      ],
      async () => ({}),
    );

    const loads = await okQueries.listCopyHistory();
    expect(loads).toHaveLength(1);
    expect(loads[0]).toMatchObject({
      file: "orders.parquet",
      table: "RAW.STRIPE.CHARGES",
      pipe: "RAW.STRIPE.CHARGES_PIPE",
      rows: 420,
      status: "Loaded",
    });

    const deniedQueries = createPipelineQueries(
      async () => {
        throw new Error("Insufficient privileges");
      },
      async () => ({}),
    );
    expect(await deniedQueries.listCopyHistory()).toEqual([]);
  });

  it("parses pipe definitions, status JSON, and issues ALTER PIPE SQL", async () => {
    const executed: string[] = [];
    const queries = createPipelineQueries(
      async (sql) => {
        if (sql === "SHOW PIPES IN ACCOUNT") {
          return [
            {
              database_name: "RAW",
              schema_name: "STRIPE",
              name: "CHARGES_PIPE",
              definition:
                "COPY INTO RAW.STRIPE.CHARGES FROM @RAW.STRIPE.S3_STAGE FILE_FORMAT=(TYPE=PARQUET)",
            },
          ];
        }
        if (sql.includes("SYSTEM$PIPE_STATUS")) {
          return [
            {
              status: JSON.stringify({
                executionState: "PAUSED",
                pendingFileCount: 7,
              }),
            },
          ];
        }
        return [];
      },
      async (sql) => {
        executed.push(sql);
      },
    );

    const pipes = await queries.listPipes();
    expect(pipes).toEqual([
      {
        key: "RAW.STRIPE.CHARGES_PIPE",
        name: "CHARGES_PIPE",
        database: "RAW",
        schema: "STRIPE",
        stage: "RAW.STRIPE.S3_STAGE",
        table: "RAW.STRIPE.CHARGES",
        state: "PAUSED",
        pending: 7,
      },
    ]);

    await queries.alterPipe("RAW.STRIPE.CHARGES_PIPE", "resume");
    expect(executed[0]).toBe(
      'ALTER PIPE "RAW"."STRIPE"."CHARGES_PIPE" SET PIPE_EXECUTION_PAUSED = FALSE',
    );
  });

  it("combines SHOW TASKS with TASK_HISTORY and flags failure-suspended tasks", async () => {
    const executed: string[] = [];
    const queries = createPipelineQueries(
      async (sql) => {
        if (sql === "SHOW TASKS IN ACCOUNT") {
          return [
            {
              database_name: "ANALYTICS",
              schema_name: "MARTS",
              name: "BUILD_ORDERS",
              warehouse: "ETL_WH",
              schedule: "USING CRON 0 * * * * UTC",
              predecessors: "[]",
              state: "suspended",
              definition: "INSERT INTO FCT_ORDERS SELECT * FROM STG_ORDERS",
            },
          ];
        }
        if (sql.includes("TASK_HISTORY")) {
          return [
            {
              db: "ANALYTICS",
              schema: "MARTS",
              name: "BUILD_ORDERS",
              state: "FAILED",
              error: "Numeric value 'N/A' is not recognized",
              at: "2026-12-01T09:00:00Z",
            },
            {
              db: "ANALYTICS",
              schema: "MARTS",
              name: "BUILD_ORDERS",
              state: "SUCCEEDED",
              error: null,
              at: "2026-12-01T08:00:00Z",
            },
          ];
        }
        return [];
      },
      async (sql) => {
        executed.push(sql);
      },
    );

    const tasks = await queries.listTasks();
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      key: "ANALYTICS.MARTS.BUILD_ORDERS",
      state: "suspended",
      suspendedByFailures: true,
      result: "FAILED",
      history: ["SUCCEEDED", "FAILED"],
    });

    await queries.executeTask("ANALYTICS.MARTS.BUILD_ORDERS");
    await queries.alterTask("ANALYTICS.MARTS.BUILD_ORDERS", "resume");
    expect(executed).toEqual([
      'EXECUTE TASK "ANALYTICS"."MARTS"."BUILD_ORDERS"',
      'ALTER TASK "ANALYTICS"."MARTS"."BUILD_ORDERS" RESUME',
    ]);
  });
});

describe("createAccountQueries", () => {
  it("parses resource monitors, users, roles, and parameters", async () => {
    const queries = createAccountQueries(
      async (sql) => {
        if (sql === "SHOW RESOURCE MONITORS") {
          return [
            {
              name: "MONTHLY_LIMIT",
              credit_quota: 2000,
              used_credits: 1420,
              frequency: "MONTHLY",
              level: "ACCOUNT",
              warehouses: "",
              notify_at: "75%, 95%",
              suspend_at: "100%",
              suspend_immediately_at: "",
            },
          ];
        }
        if (sql === "SHOW USERS") {
          return [
            {
              name: "ANNA",
              type: "PERSON",
              default_role: "ANALYST",
              ext_authn_duo: true,
              last_success_login: "2026-12-01T10:00:00Z",
              disabled: false,
            },
            {
              name: "DBT_SVC",
              type: "SERVICE",
              default_role: "TRANSFORMER",
              ext_authn_duo: false,
              last_success_login: null,
              disabled: false,
            },
          ];
        }
        return [];
      },
      async () => ({}),
    );

    const monitors = await queries.listResourceMonitors();
    expect(monitors[0]).toEqual({
      name: "MONTHLY_LIMIT",
      quota: 2000,
      used: 1420,
      frequency: "MONTHLY",
      warehouses: ["Account"],
      notifyAt: [75, 95],
      suspendAt: 100,
      suspendImmediateAt: null,
    });

    const users = await queries.listUsers();
    expect(users).toEqual([
      {
        name: "ANNA",
        kind: "Person",
        role: "ANALYST",
        mfa: true,
        lastLogin: "2026-12-01T10:00:00Z",
        disabled: false,
      },
      {
        name: "DBT_SVC",
        kind: "Service",
        role: "TRANSFORMER",
        mfa: false,
        lastLogin: null,
        disabled: false,
      },
    ]);
  });
});
