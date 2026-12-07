/* Connections, variables and pools, narrowed over their whole lists. */
import {
  defineResource,
  type Page,
  pageInput,
  poll,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { brandLogos } from "../brands.js";
import type { AirflowClient, AirflowContext } from "../context.js";
import { includes, readAll, slice } from "./read-all.js";

/* One convention: the product's full name, as its vendor writes it. */
const TYPE_NAMES: Record<string, string> = {
  aws: "Amazon Web Services",
  clickhouse: "ClickHouse",
  duckdb: "DuckDB",
  google_cloud_platform: "Google Cloud Platform",
  http: "HTTP",
  mysql: "MySQL",
  postgres: "PostgreSQL",
  redshift: "Amazon Redshift",
  s3: "Amazon S3",
  sftp: "SFTP",
  slack: "Slack",
  snowflake: "Snowflake",
};

/** Types offered while one is typed; any other is accepted. */
export const CONNECTION_TYPES = Object.keys(TYPE_NAMES).sort();

/** The name of a `conn_type`; an unlisted one is made readable. */
export const connectionTypeName = (type: string) =>
  TYPE_NAMES[type] ??
  type
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

export const connectionList = defineResource({
  id: "connection-list",
  input: pageInput.extend({ type: z.string().max(100).default("") }),
  query: async (input, { client }: AirflowContext) => {
    const all = await readAll((query) => client.listConnectionPage(query));
    const types = [...new Set(all.items.map((item) => item.connectionType))]
      .map((value) => ({
        value,
        label: connectionTypeName(value),
        image: brandLogos[value],
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
    const found = all.items
      .filter(
        (item) =>
          (!input.type || item.connectionType === input.type) &&
          includes(
            input.search,
            item.connectionId,
            item.host,
            item.description,
          ),
      )
      .sort((a, b) => a.connectionId.localeCompare(b.connectionId));
    const page = slice(found, input);
    return {
      total: page.total,
      items: page.items.map((item) => ({
        ...item,
        typeName: connectionTypeName(item.connectionType),
        logo: brandLogos[item.connectionType] ?? "",
        target: item.host
          ? `${item.host}${item.port ? `:${item.port}` : ""}${item.schema ? ` / ${item.schema}` : ""}`
          : "",
      })),
      choices: { type: types },
      note: all.note,
    } satisfies Page<unknown>;
  },
  refresh: poll("30s"),
});

export const variableList = defineResource({
  id: "variable-list",
  input: pageInput,
  query: async (input, { client }: AirflowContext) => {
    const all = await readAll((query) => client.listVariablePage(query));
    const found = all.items
      .filter((item) => includes(input.search, item.key, item.description))
      .sort((a, b) => a.key.localeCompare(b.key));
    const page = slice(found, input);
    return {
      total: page.total,
      // Never the value: it is read only when someone asks for that one.
      items: page.items.map(({ key, description }) => ({ key, description })),
      note: all.note,
    } satisfies Page<unknown>;
  },
  refresh: poll("30s"),
});

export const variableValue = defineResource({
  id: "variable-value",
  input: z.object({ key: z.string().min(1).max(200) }),
  query: async ({ key }, { client }: AirflowContext) => ({
    value: await client.getVariable(key),
  }),
});

async function everyPool(client: AirflowClient) {
  return readAll((query) => client.listPoolPage(query), 500);
}

export const poolCards = defineResource({
  id: "pool-cards",
  query: async (_, { client }: AirflowContext) => {
    const all = await everyPool(client);
    return {
      items: all.items.map((pool) => ({
        name: pool.name,
        description: pool.description,
        slots: pool.slots,
        running: pool.runningSlots,
        waiting: pool.queuedSlots,
      })),
      ...(all.note ? { note: all.note } : {}),
    };
  },
  refresh: poll("15s"),
});
