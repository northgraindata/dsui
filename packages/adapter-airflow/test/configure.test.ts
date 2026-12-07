import { describe, expect, test } from "bun:test";
import type { AirflowClient, AirflowContext } from "../src/context";
import { createContext } from "../src/context";
import { activity } from "../src/resources/activity";
import {
  connectionList,
  poolCards,
  variableList,
  variableValue,
} from "../src/resources/configure";
import { MOST_RECORDS, readAll } from "../src/resources/read-all";

const ctx = (client: Partial<AirflowClient>) =>
  createContext(client as AirflowClient, {} as never);

const run = <T>(
  resource: {
    definition: { query: (input: never, ctx: AirflowContext) => unknown };
    (input: never): { input: unknown };
  },
  input: Record<string, unknown>,
  context: AirflowContext,
) =>
  resource.definition.query(
    resource(input as never).input as never,
    context,
  ) as Promise<T>;

type Page<T> = {
  items: T[];
  total: number;
  note?: string;
  counts?: unknown;
  choices?: unknown;
};

/** Serves `items` a hundred at a time, as Airflow does. */
const paged =
  <T>(items: T[]) =>
  async ({ limit, offset }: { limit: number; offset: number }) => ({
    items: items.slice(offset, offset + limit),
    total: items.length,
  });

describe("reading a whole list", () => {
  test("follows every page", async () => {
    const read = await readAll(paged(Array.from({ length: 250 }, (_, i) => i)));
    expect(read.items).toHaveLength(250);
    expect(read.note).toBeUndefined();
  });

  test("stops at its limit and says so", async () => {
    const read = await readAll(
      paged(Array.from({ length: MOST_RECORDS + 40 }, (_, i) => i)),
    );
    expect(read.items).toHaveLength(MOST_RECORDS);
    expect(read.note).toBe("Only the first 5,000 of 5,040 are listed here.");
  });
});

const connection = (id: string, type: string, host = "", description = "") => ({
  connectionId: id,
  connectionType: type,
  host,
  description,
  login: "",
  schema: "",
  port: type === "postgres" ? 5432 : null,
});

describe("connections", () => {
  const client = {
    listConnectionPage: paged([
      connection("warehouse", "snowflake", "acme.eu", "Main warehouse"),
      connection("billing_db", "postgres", "billing.internal", "Replica"),
      connection("exports", "aws", "", "Partner files"),
    ]),
  };

  test("are searched by ID, host and description", async () => {
    for (const [search, id] of [
      ["bill", "billing_db"],
      ["acme.eu", "warehouse"],
      ["partner", "exports"],
    ]) {
      const page = await run<Page<{ connectionId: string }>>(
        connectionList as never,
        { search },
        ctx(client),
      );
      expect(page.items.map((item) => item.connectionId)).toEqual([
        id as string,
      ]);
    }
  });

  test("are filtered by type, and offer the types there are", async () => {
    const page = await run<Page<{ typeName: string; target: string }>>(
      connectionList as never,
      { type: "postgres" },
      ctx(client),
    );
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({
      typeName: "PostgreSQL",
      target: "billing.internal:5432",
    });
    expect(page.choices).toMatchObject({
      type: [
        { value: "aws", label: "Amazon Web Services" },
        { value: "postgres", label: "PostgreSQL" },
        { value: "snowflake", label: "Snowflake" },
      ],
    });
  });
});

test("the variable list never carries a value", async () => {
  const page = await run<Page<Record<string, unknown>>>(
    variableList as never,
    { search: "env" },
    ctx({
      listVariablePage: paged([
        { key: "environment", description: "", isEncrypted: false },
        { key: "other", description: "", isEncrypted: false },
      ]),
    }),
  );
  expect(page.items).toHaveLength(1);
  expect(page.items[0]).not.toHaveProperty("value");
});

test("one value is read when it is asked for", async () => {
  const asked: string[] = [];
  const value = await run(
    variableValue as never,
    { key: "environment" },
    ctx({
      getVariable: async (key) => {
        asked.push(key);
        return "production";
      },
    }),
  );
  expect(value).toEqual({ value: "production" });
  expect(asked).toEqual(["environment"]);
});

test("a pool's card counts what takes its slots", async () => {
  const cards = await run(
    poolCards as never,
    {},
    ctx({
      listPoolPage: paged([
        {
          name: "dbt",
          slots: 8,
          occupiedSlots: 8,
          runningSlots: 8,
          queuedSlots: 5,
          openSlots: 0,
          description: "dbt",
        },
      ]),
    }),
  );
  expect(cards).toEqual({
    items: [
      { name: "dbt", description: "dbt", slots: 8, running: 8, waiting: 5 },
    ],
  });
});

const event = (
  id: number,
  owner: string,
  dagId = "daily",
  name = "success",
) => ({
  eventLogId: String(id),
  timestamp: "2026-11-28T10:00:00Z",
  event: name,
  dagId,
  taskId: id % 2 ? "load" : "publish",
  owner,
});

describe("activity", () => {
  const events = [
    event(1, "airflow"),
    event(2, "anna", "daily", "trigger_dag_run"),
    event(3, "airflow", "ingest", "failed"),
    event(4, "marek", "ingest"),
  ];
  function client() {
    const asked: Record<string, unknown>[] = [];
    return {
      asked,
      context: ctx({
        listEventLogPage: async (query) => {
          asked.push(query as unknown as Record<string, unknown>);
          const found = events.filter(
            (item) =>
              (!query.owner || item.owner === query.owner) &&
              (!query.dagId || item.dagId === query.dagId),
          );
          return {
            items: found.slice(query.offset, query.offset + query.limit),
            total: found.length,
          };
        },
      }),
    };
  }

  test("without a filter pages the whole log in Airflow", async () => {
    const { asked, context } = client();
    const page = await run<Page<unknown>>(
      activity as never,
      { limit: 2, offset: 2 },
      context,
    );
    expect(page.items).toHaveLength(2);
    expect(page.total).toBe(4);
    expect(page.note).toBeUndefined();
    expect(page.counts).toEqual({ who: { "": 4, people: 2, airflow: 2 } });
    expect(asked.some((query) => query.offset === 2)).toBe(true);
  });

  test("asks Airflow itself for what Airflow did", async () => {
    const { asked, context } = client();
    const page = await run<Page<unknown>>(
      activity as never,
      { who: "airflow" },
      context,
    );
    expect(page.total).toBe(2);
    expect(page.note).toBeUndefined();
    expect(asked.some((query) => query.owner === "airflow")).toBe(true);
  });

  for (const [name, input, found] of [
    ["by people", { who: "people" }, 2],
    ["by part of a DAG's name", { search: "inge" }, 2],
    ["by event", { event: "failed" }, 1],
    ["by user", { user: "anna" }, 1],
  ] as const)
    test(`${name} looks within the latest events and says so`, async () => {
      const page = await run<Page<unknown>>(
        activity as never,
        input,
        client().context,
      );
      expect(page.total).toBe(found);
      expect(page.note).toBe("Filtered within the latest 1,000 events.");
    });

  test("keeps to one DAG on its own tab", async () => {
    const { asked, context } = client();
    const page = await run<Page<unknown>>(
      activity as never,
      { dagId: "ingest" },
      context,
    );
    expect(page.total).toBe(2);
    expect(asked.every((query) => query.dagId === "ingest")).toBe(true);
  });
});
