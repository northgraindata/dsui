/* Assets, which Airflow 2 calls datasets. */
import {
  defineResource,
  type HeaderFact,
  type LineageData,
  type LineageNode,
  type Page,
  pageInput,
  poll,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { AirflowClient, AirflowContext, Asset } from "../context.js";
import { stateName, stateTone } from "../states.js";
import { includes, readAll, slice } from "./read-all.js";

export const assetInput = z.object({
  assetId: z.coerce.number().int().nonnegative(),
});

/** Airflow stores only a URI, so its scheme is what tells the system. */
export const assetGlyph = (uri: string) =>
  /^(s3|gs|wasbs?|abfss?):/.test(uri)
    ? "bucket"
    : /^https?:/.test(uri)
      ? "http"
      : "database";

async function lastEventAt(client: AirflowClient, assetId: number) {
  const { items } = await client.listAssetEventPage(assetId, {
    limit: 1,
    offset: 0,
    search: "",
  });
  return items[0]?.timestamp ?? "";
}

/** Requests made at once for the rows of one page. */
const AT_ONCE = 6;

async function inGroups<T, R>(items: T[], read: (item: T) => Promise<R>) {
  const results: R[] = [];
  for (let at = 0; at < items.length; at += AT_ONCE)
    results.push(
      ...(await Promise.all(items.slice(at, at + AT_ONCE).map(read))),
    );
  return results;
}

export const assetList = defineResource({
  id: "asset-list",
  input: pageInput.extend({ group: z.string().max(200).default("") }),
  query: async (input, { client }: AirflowContext) => {
    // Airflow has no group filter and searches name and URI apart.
    const all = await readAll((query) => client.listAssetPage(query));
    const found = all.items
      .filter(
        (item) =>
          (!input.group || item.group === input.group) &&
          includes(input.search, item.name, item.uri),
      )
      // An asset carries no time of its last event to sort by.
      .sort((a, b) => a.name.localeCompare(b.name));
    const page = slice(found, input);
    return {
      total: page.total,
      // Each last event is a request, so only the rows shown are read.
      items: await inGroups(page.items, async (item) => {
        const at = await lastEventAt(client, item.assetId);
        const scheduled = item.consumerDags.length;
        return {
          assetId: item.assetId,
          name: item.name,
          uri: item.uri,
          group: item.group,
          glyph: assetGlyph(item.uri),
          writtenBy: item.producerDags.join(", "),
          schedules: scheduled
            ? `${scheduled} DAG${scheduled === 1 ? "" : "s"}`
            : "",
          lastEventAt: at,
          lastEventNote: at ? "" : "No events yet",
        };
      }),
      choices: {
        group: [...new Set(all.items.map((item) => item.group))]
          .filter(Boolean)
          .sort(),
      },
      note: all.note,
    } satisfies Page<unknown>;
  },
  refresh: poll("30s"),
});

/** What the asset's page shows above its lineage. */
export const assetHeader = defineResource({
  id: "asset-header",
  input: assetInput,
  query: async ({ assetId }, { client }: AirflowContext) => {
    const [asset, at] = await Promise.all([
      client.getAsset(assetId),
      lastEventAt(client, assetId),
    ]);
    const facts: HeaderFact[] = [
      at
        ? { kind: "text", icon: "clock", label: "Last event", at }
        : { kind: "text", icon: "clock", label: "No events yet" },
      ...(asset.group ? [{ kind: "tag" as const, label: asset.group }] : []),
    ];
    return [{ name: asset.name, uri: asset.uri, facts }];
  },
  refresh: poll("30s"),
});

/** The most DAGs drawn on each side of an asset. */
const DAGS_DRAWN = 8;

async function dagNode(
  client: AirflowClient,
  dagId: string,
): Promise<LineageNode> {
  const path = `/dags/${encodeURIComponent(dagId)}`;
  const dag = await client.getDag(dagId);
  if (dag.isPaused)
    return { name: dagId, detail: "Paused", tone: "muted", path };
  const latest = (await client.listDagRuns(dagId))[0];
  return latest
    ? {
        name: dagId,
        detail: `Latest run ${stateName(latest.state).toLowerCase()}`,
        tone: stateTone(latest.state),
        path,
      }
    : { name: dagId, detail: "Never run", tone: "muted", path };
}

export const assetLineage = defineResource({
  id: "asset-lineage",
  input: assetInput,
  query: async (
    { assetId },
    { client }: AirflowContext,
  ): Promise<LineageData> => {
    const asset: Asset = await client.getAsset(assetId);
    const side = async (ids: readonly string[], empty: string) => ({
      empty,
      items: await inGroups(ids.slice(0, DAGS_DRAWN), (id) =>
        dagNode(client, id),
      ),
      ...(ids.length > DAGS_DRAWN
        ? { more: `${ids.length - DAGS_DRAWN} more DAGs` }
        : {}),
    });
    const [upstream, downstream] = await Promise.all([
      side(asset.producerDags, "No task writes it"),
      side(asset.consumerDags, "No DAG waits for it"),
    ]);
    return {
      subject: {
        name: asset.name,
        detail: "this asset",
        icon: assetGlyph(asset.uri),
      },
      upstream,
      downstream,
    };
  },
  refresh: poll("30s"),
});

export const assetEventList = defineResource({
  id: "asset-event-list",
  input: pageInput.extend(assetInput.shape),
  query: ({ assetId, ...query }, { client }: AirflowContext) =>
    client.listAssetEventPage(assetId, query),
  refresh: poll("10s"),
});
