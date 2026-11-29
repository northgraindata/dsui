/*
 * The event log. Airflow pages it and filters by an exact user, DAG or task.
 * What it cannot filter, such as "everyone but airflow" or part of a name, is
 * looked for in the latest events, and the page says so.
 */
import {
  defineResource,
  type Page,
  pageInput,
  poll,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type {
  AirflowClient,
  AirflowContext,
  AirflowEventLog,
} from "../context.js";
import { includes, readAll, slice } from "./read-all.js";

/** Ten requests. */
export const RECENT_EVENTS = 1000;
const SYSTEM = "airflow";
const RANGE_HOURS = { "": 0, "24h": 24, "7d": 168 } as const;
const CHOICES_TTL_MS = 5 * 60_000;

const TONES: Record<string, string> = {
  success: "healthy",
  failed: "unavailable",
  running: "info",
};

const row = (event: AirflowEventLog) => ({
  ...event,
  // People are named; Airflow's own entries need no mark.
  initials: event.owner && event.owner !== SYSTEM ? event.owner : "",
  tone: TONES[event.event] ?? "",
});

const recent = (client: AirflowClient, dagId?: string, after?: string) =>
  readAll(
    ({ limit, offset }) =>
      client.listEventLogPage({
        limit,
        offset,
        search: "",
        ...(dagId ? { dagId } : {}),
        ...(after ? { after } : {}),
      }),
    RECENT_EVENTS,
  );

type Choices = { event: string[]; user: string[] };

/** What the dropdowns offer changes slowly and costs ten requests. */
const cache = new WeakMap<
  AirflowClient,
  Map<string, { until: number; value: Promise<Choices> }>
>();

const sorted = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

function choicesOf(client: AirflowClient, dagId?: string) {
  let known = cache.get(client);
  if (!known) {
    known = new Map();
    cache.set(client, known);
  }
  const key = dagId ?? "";
  const found = known.get(key);
  if (found && found.until > Date.now()) return found.value;
  const value = recent(client, dagId).then(({ items }) => ({
    event: sorted(items.map((item) => item.event)),
    user: sorted(items.map((item) => item.owner)),
  }));
  known.set(key, { until: Date.now() + CHOICES_TTL_MS, value });
  value.catch(() => known?.delete(key));
  return value;
}

export const activity = defineResource({
  id: "activity",
  input: pageInput.extend({
    dagId: z.string().max(250).default(""),
    who: z.enum(["", "people", "airflow"]).default(""),
    event: z.string().max(100).default(""),
    user: z.string().max(100).default(""),
    range: z.enum(["", "24h", "7d"]).default(""),
  }),
  query: async (input, { client }: AirflowContext) => {
    const dagId = input.dagId || undefined;
    const hours = RANGE_HOURS[input.range];
    const after = hours
      ? new Date(Date.now() - hours * 3_600_000).toISOString()
      : undefined;
    const exact = {
      ...(dagId ? { dagId } : {}),
      ...(after ? { after } : {}),
    };
    const count = async (owner?: string) =>
      (
        await client.listEventLogPage({
          limit: 1,
          offset: 0,
          search: "",
          ...exact,
          ...(owner ? { owner } : {}),
        })
      ).total;
    const [all, system, choices] = await Promise.all([
      count(),
      count(SYSTEM),
      choicesOf(client, dagId),
    ]);
    const shared = {
      counts: { who: { "": all, people: all - system, airflow: system } },
      choices,
    };
    const within =
      input.who === "people" || input.search || input.event || input.user;
    if (!within) {
      const page = await client.listEventLogPage({
        limit: input.limit,
        offset: input.offset,
        search: "",
        ...exact,
        ...(input.who === "airflow" ? { owner: SYSTEM } : {}),
      });
      return {
        ...shared,
        total: page.total,
        items: page.items.map(row),
      } satisfies Page<unknown>;
    }
    const latest = await recent(client, dagId, after);
    const found = latest.items.filter(
      (item) =>
        (input.who !== "people" || (item.owner && item.owner !== SYSTEM)) &&
        (input.who !== "airflow" || item.owner === SYSTEM) &&
        (!input.event || item.event === input.event) &&
        (!input.user || item.owner === input.user) &&
        includes(input.search, item.dagId, item.taskId),
    );
    const page = slice(found, input);
    return {
      ...shared,
      total: page.total,
      items: page.items.map(row),
      note: `Filtered within the latest ${RECENT_EVENTS.toLocaleString("en-US")} events.`,
    } satisfies Page<unknown>;
  },
  refresh: poll("30s"),
});
