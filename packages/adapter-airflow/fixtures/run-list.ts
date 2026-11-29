/* Invented runs for the gallery, shaped like the runs resource. */
import type { Shape } from "../../ui-fixtures/src";
import type { RunList, RunRow } from "../src/resources/run-list";
import { stateName, stateTone } from "../src/states";

const DAGS = [
  "daily_revenue",
  "customer_360",
  "ingest_orders",
  "sync_crm_contacts",
  "build_finance_marts",
  "validate_accounts",
];
const TYPES = [
  "Scheduled",
  "Scheduled",
  "Scheduled",
  "Manual",
  "Asset triggered",
];
const LONG =
  "_with_an_unusually_long_identifier_that_never_offers_a_natural_wrapping_point";

function row(index: number, longText: boolean): RunRow {
  const state =
    index % 11 === 1
      ? "running"
      : index % 13 === 4
        ? "failed"
        : index % 17 === 2
          ? "queued"
          : "success";
  const startedAt = new Date(
    Date.UTC(2026, 0, 15, 13, 50 - index * 7),
  ).toISOString();
  return {
    dagId: `${DAGS[index % DAGS.length]}${longText ? LONG : ""}`,
    dagRunId: `scheduled__${index}`,
    state,
    stateLabel: stateName(state),
    stateTone: state === "queued" ? "queued" : stateTone(state),
    typeLabel: TYPES[index % TYPES.length] as string,
    startedAt: state === "queued" ? "" : startedAt,
    duration:
      state === "queued"
        ? { ms: null, note: "waiting" }
        : { ms: (1 + ((index * 7) % 40)) * 60_000 },
  };
}

export function runListFixture({ rows, longText }: Shape): RunList {
  const items = Array.from({ length: rows }, (_, index) =>
    row(index, longText),
  );
  const of = (state: string) =>
    items.filter((item) => item.state === state).length;
  return {
    items,
    total: items.length,
    counts: {
      state: {
        "": items.length,
        running: of("running"),
        failed: of("failed"),
        queued: of("queued"),
        success: of("success"),
      },
    },
    supports: ["state", "type", "range"],
  };
}
