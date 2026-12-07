/* What the DAG page shows besides its grid: facts, assets, code and events. */
import {
  defineResource,
  type HeaderFact,
  type Page,
  pageInput,
  poll,
  type RunGridLinks,
} from "@northgraindata/dsui-adapter-sdk";
import type {
  AirflowClient,
  AirflowContext,
  Asset,
  DagDetails,
  DagRun,
} from "../context.js";
import { stateName, stateTone } from "../states.js";
import { dagInput } from "./dags.js";

/** The line under a DAG's name. */
export function dagFacts(
  dag: DagDetails,
  latest: DagRun | undefined,
): HeaderFact[] {
  const state: HeaderFact = dag.isPaused
    ? { kind: "state", label: "Paused", tone: "muted" }
    : latest
      ? {
          kind: "state",
          label: `Last run ${stateName(latest.state).toLowerCase()}`,
          tone: stateTone(latest.state),
        }
      : { kind: "state", label: "Never run", tone: "muted" };
  const schedule = dag.schedule || "No schedule";
  const next = dag.isPaused ? "paused" : dag.nextRun ? "" : "not scheduled";
  return [
    state,
    {
      kind: "text",
      icon: "clock",
      label: `${schedule} · next${next ? ` ${next}` : ""}`,
      ...(next ? {} : { at: dag.nextRun }),
    },
    ...dag.ownerList.map(
      (owner): HeaderFact => ({ kind: "owner", label: owner }),
    ),
    ...dag.tagList.map((tag): HeaderFact => ({ kind: "tag", label: tag })),
  ];
}

async function lastEvent(client: AirflowClient, asset: Asset) {
  const { items } = await client.listAssetEventPage(asset.assetId, {
    limit: 1,
    offset: 0,
    search: "",
  });
  const at = items[0]?.timestamp;
  return at ? { detail: "last event", at } : { detail: "no events yet" };
}

/** The most assets listed on each side, so the panel costs a few requests. */
const ASSETS_SHOWN = 10;

export const dagAssets = defineResource({
  id: "dag-assets",
  input: dagInput,
  query: async (
    { dagId },
    { client }: AirflowContext,
  ): Promise<RunGridLinks> => {
    const assets = await client.listDagAssets(dagId);
    const group = async (
      label: string,
      matching: readonly Asset[],
    ): Promise<RunGridLinks["groups"][number]> => ({
      label:
        matching.length > ASSETS_SHOWN
          ? `${label} · first ${ASSETS_SHOWN} of ${matching.length}`
          : label,
      empty: "Nothing declared.",
      items: await Promise.all(
        matching.slice(0, ASSETS_SHOWN).map(async (asset) => ({
          name: asset.name,
          ...(await lastEvent(client, asset)),
          path: `/assets/${asset.assetId}`,
        })),
      ),
    });
    return {
      groups: await Promise.all([
        group(
          "Waits for",
          assets.filter((asset) => asset.consumerDags.includes(dagId)),
        ),
        group(
          "Writes",
          assets.filter((asset) => asset.producerDags.includes(dagId)),
        ),
      ]),
    };
  },
  refresh: poll("60s"),
});

export const dagCode = defineResource({
  id: "dag-code",
  input: dagInput,
  query: async ({ dagId }, { client }: AirflowContext) => {
    const [dag, content] = await Promise.all([
      client.getDag(dagId),
      client.getDagSource(dagId),
    ]);
    const facts: HeaderFact[] = [
      ...(dag.lastParsedTime
        ? [
            {
              kind: "text" as const,
              label: "Last parsed",
              at: dag.lastParsedTime,
            },
          ]
        : []),
      dag.hasImportErrors
        ? { kind: "state", label: "Import errors", tone: "unavailable" }
        : { kind: "state", label: "No import errors", tone: "healthy" },
    ];
    return [{ content, path: dag.relativeFile || dag.fileLocation, facts }];
  },
});
