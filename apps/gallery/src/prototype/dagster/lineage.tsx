/* Dagster's asset graph: what a card says and what its panel offers. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import {
  FocusButtons,
  Graph,
  type GraphFilter,
  Neighbours,
  type PanelActions,
} from "../shared/graph/canvas";
import { stamp } from "../shared/time";
import { go, IconButton } from "../shared/ui";
import {
  type AssetNow,
  assetNow,
  assetStates,
  failing,
  partitionsOf,
} from "./catalog";
import { assetByKey, assets, downstream, reach } from "./graph";
import { MaterializeDialog } from "./materialize";
import {
  assetPath,
  CheckCount,
  Dot,
  KindMark,
  Kinds,
  PartitionBar,
  Pill,
  runPath,
  stateLine,
} from "./parts";
import { selectAssets } from "./select";

const of = (key: string) => assetNow.get(key) as AssetNow;

const filter = (
  id: string,
  label: string,
  tone: string,
  short: (count: number) => string,
  test: (item: AssetNow) => boolean,
): GraphFilter => ({ id, label, tone, short, test: (key) => test(of(key)) });

const filters: GraphFilter[] = [
  filter(
    "failed",
    "Failed",
    "failed",
    () => "failed",
    (item) => item.state === "failed",
  ),
  filter(
    "checks",
    "Failing checks",
    "up_for_retry",
    (count) => (count === 1 ? "bad check" : "bad checks"),
    (item) => failing(item).length > 0,
  ),
  filter(
    "stale",
    "Stale",
    "up_for_retry",
    () => "stale",
    (item) => item.state === "stale",
  ),
  filter(
    "materializing",
    "Materializing",
    "running",
    () => "running",
    (item) => item.state === "materializing",
  ),
  filter(
    "never",
    "Never materialized",
    "none",
    () => "new",
    (item) => item.state === "never",
  ),
];

const nodes = assets.map((asset) => ({ ...asset }));

const neighbour = (key: string) => ({
  key,
  name: of(key).def.name,
  tone: assetStates[of(key).state][1],
  state: assetStates[of(key).state][0],
});

function AssetCard({ item }: { item: AssetNow }) {
  const partitions = partitionsOf(item.def.key);
  return (
    <>
      <span className="gx-node-name">
        <KindMark kind={item.def.kinds[0] ?? ""} />
        <strong title={item.def.name}>{item.def.name}</strong>
      </span>
      <span className="gx-node-state">
        <Dot tone={assetStates[item.state][1]} />
        {stateLine(item)}
      </span>
      <span className="gx-node-facts">
        {item.checks.length ? <CheckCount item={item} /> : null}
        {item.freshness && !item.freshness.passing ? (
          <span className="dx-checks" data-state="up_for_retry">
            <Glyph name="clock" size={11} />
            Overdue
          </span>
        ) : null}
        {partitions ? (
          <PartitionBar partitions={partitions} label={false} />
        ) : null}
      </span>
    </>
  );
}

export function Lineage({
  only,
  openAll,
  stateKey,
  initialQuery,
  focusKey,
}: {
  /** Restricts the graph to these assets, such as a job's. */
  only?: readonly string[];
  openAll?: boolean;
  stateKey: string;
  initialQuery?: string;
  focusKey?: string;
}) {
  const [dialog, setDialog] = useState<readonly string[]>();
  const materialize = (keys: readonly string[], label: string) => (
    <Button
      size="small"
      onClick={() => setDialog(keys)}
      disabled={keys.length > 50}
    >
      <Glyph name="bolt" size={13} />
      {label}
    </Button>
  );
  return (
    <>
      <Graph
        nodes={only ? nodes.filter((node) => only.includes(node.key)) : nodes}
        noun="assets"
        select={selectAssets}
        reach={reach}
        placeholder="Select assets:  fct_invoices+   +churn_model   group:core   kind:dbt"
        help="Type part of a name, or use group:, kind:, owner: or code_location:."
        filters={filters}
        card={(key) => ({
          tone: assetStates[of(key).state][1],
          label: `${of(key).def.name}, ${assetStates[of(key).state][0]}`,
          content: <AssetCard item={of(key)} />,
        })}
        groupIcon={(keys) => (
          <KindMark kind={assetByKey.get(keys[0] ?? "")?.kinds[0] ?? ""} />
        )}
        panel={(key, actions) => (
          <NodePanel
            item={of(key)}
            actions={actions}
            onMaterialize={() => setDialog([key])}
          />
        )}
        onOpen={(key) => go(assetPath(key))}
        actions={(shown, narrowed) =>
          materialize(
            shown,
            narrowed
              ? `Materialize selection (${shown.length})`
              : only
                ? "Materialize all"
                : "Materialize",
          )
        }
        pickedActions={(picked) => materialize(picked, "Materialize selected")}
        openAll={openAll}
        stateKey={`dagster:${stateKey}`}
        initialQuery={initialQuery}
        focusKey={focusKey}
      />
      {dialog ? (
        <MaterializeDialog keys={dialog} onClose={() => setDialog(undefined)} />
      ) : null}
    </>
  );
}

function NodePanel({
  item,
  actions,
  onMaterialize,
}: {
  item: AssetNow;
  actions: PanelActions;
  onMaterialize: () => void;
}) {
  const { def, latest } = item;
  const partitions = partitionsOf(def.key);
  const [label, tone] = assetStates[item.state];
  const run = item.failedRun ?? item.runningRun;
  return (
    <aside className="gx-node-panel" aria-label={`Asset ${def.name}`}>
      <header>
        <div>
          <strong title={def.key}>{def.name}</strong>
          <small>
            {def.group} · {def.location}
          </small>
        </div>
        <IconButton icon="close" label="Close panel" onClick={actions.close} />
      </header>
      <Pill tone={tone} label={label} />
      <Kinds kinds={def.kinds} />
      <p>{def.description}</p>
      {item.failedRun?.failure ? (
        <div className="gx-error-line">
          <code>{item.failedRun.failure.line}</code>
        </div>
      ) : null}
      {item.staleCause ? (
        <p className="ax-warn">Stale because {item.staleCause}.</p>
      ) : null}
      <div className="gx-panel-actions">
        <Button size="small" onClick={onMaterialize}>
          <Glyph name="bolt" size={13} />
          Materialize
        </Button>
        <Button
          size="small"
          variant="secondary"
          onClick={() => go(assetPath(def.key))}
        >
          Open asset
        </Button>
        {run ? (
          <Button
            size="small"
            variant="secondary"
            onClick={() => go(runPath(run.id))}
          >
            {item.failedRun ? "View failed run" : "View run"}
          </Button>
        ) : null}
      </div>
      <dl>
        <dt>Last materialized</dt>
        <dd>{latest ? stamp(latest.at) : "Never"}</dd>
        <dt>Rows</dt>
        <dd>{latest ? latest.rows.toLocaleString("en") : "—"}</dd>
        <dt>Checks</dt>
        <dd>
          <CheckCount item={item} />
        </dd>
        {partitions ? (
          <>
            <dt>Partitions</dt>
            <dd>
              <PartitionBar partitions={partitions} />
            </dd>
          </>
        ) : null}
      </dl>
      <FocusButtons name={def.name} onQuery={actions.query} />
      <Neighbours
        title="Depends on"
        items={def.deps.map(neighbour)}
        onPick={actions.pick}
      />
      <Neighbours
        title="Used by"
        items={(downstream.get(def.key) ?? []).map(neighbour)}
        onPick={actions.pick}
      />
    </aside>
  );
}
