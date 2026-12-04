/* Invented DAGs for the gallery, shaped like the DAG list resource. */
import type { Shape } from "../../ui-fixtures/src";
import type { DagList, DagRow } from "../src/resources/dag-list";
import { stateName, stateTone } from "../src/states";

const NAMES = [
  "daily_revenue",
  "customer_360",
  "ingest_orders",
  "sync_crm_contacts",
  "build_finance_marts",
  "validate_accounts",
  "export_warehouse_snapshot",
  "refresh_feature_store",
];
const OWNERS = ["analytics", "data-platform", "finance", "ml"];
const TAGS = ["core", "finance", "ingestion", "dbt", "ml", "reporting"];
const LONG =
  "_with_an_unusually_long_identifier_that_never_offers_a_natural_wrapping_point";

const at = (day: number, hour: number) =>
  new Date(Date.UTC(2026, 0, day, hour, 15, 7)).toISOString();

function row(index: number, longText: boolean): DagRow {
  const round = Math.floor(index / NAMES.length);
  const name = `${NAMES[index % NAMES.length]}${round ? `_${round}` : ""}${longText ? LONG : ""}`;
  const isPaused = index % 7 === 6;
  const latest =
    index % 5 === 1 ? "failed" : index % 5 === 3 ? "running" : "success";
  const history = Array.from(
    { length: index % 11 === 10 ? 0 : 14 },
    (_, run) => {
      const state =
        run === 13 ? latest : (run + index) % 9 === 0 ? "failed" : "success";
      return {
        state,
        label: stateName(state),
        tone: stateTone(state),
        startedAt: at(run + 1, (index % 12) + 1),
        durationMs:
          state === "running"
            ? null
            : 45_000 + ((run * 17 + index) % 40) * 1000,
      };
    },
  );
  const last = history.at(-1);
  return {
    dagId: name,
    name,
    isPaused,
    tags: TAGS.slice(index % 3, (index % 3) + (index % 4)),
    owners: OWNERS[index % OWNERS.length] as string,
    schedule: index % 3 ? "@daily" : "0 */6 * * *",
    nextRunAt: isPaused ? "" : at(16, (index % 12) + 1),
    lastRunAt: last?.startedAt ?? "",
    lastRunDurationMs: last?.durationMs ?? null,
    statusLabel: isPaused ? "Paused" : (last?.label ?? "Never run"),
    statusTone: isPaused ? "muted" : (last?.tone ?? "muted"),
    history,
  };
}

export function dagListFixture({ rows, longText }: Shape): DagList {
  const items = Array.from({ length: rows }, (_, index) =>
    row(index, longText),
  );
  const paused = items.filter((item) => item.isPaused).length;
  const latest = (state: string) =>
    items.filter((item) => item.history.at(-1)?.state === state).length;
  return {
    items,
    total: items.length,
    counts: {
      status: { "": items.length, active: items.length - paused, paused },
      latest: { failed: latest("failed"), running: latest("running") },
    },
    choices: { tag: [...TAGS].sort(), owner: [...OWNERS].sort() },
    supports: ["status", "latest", "tag", "owner", "sort"],
  };
}
