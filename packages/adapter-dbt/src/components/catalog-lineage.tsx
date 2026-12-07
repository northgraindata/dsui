/* The project's lineage: groups first, resources when asked for. */
import { StatusPill } from "@northgraindata/dsui-adapter-sdk/components/ui/status-pill";
import { Button } from "@northgraindata/dsui-ui";
import type { CatalogResource } from "../views/catalog";
import {
  type CatalogIndex,
  type Go,
  graphFiltersOf,
  logoOf,
  Mark,
  resourcePath,
  selectorName,
  typeName,
} from "./catalog-shared";
import { Glyph, TypeMark } from "./docs/marks";
import {
  FocusButtons,
  Graph,
  Neighbours,
  type PanelActions,
} from "./proto/graph/canvas";
import { TestCount } from "./proto/tests";
import { stamp } from "./proto/time";
import { IconButton } from "./proto/ui";

function NodePanel({
  index,
  item,
  actions,
  onRun,
  go,
}: {
  index: CatalogIndex;
  item: CatalogResource;
  actions: PanelActions;
  onRun: (selection: string) => void;
  go: Go;
}) {
  const { label, tone } = item.state;
  const result = item.last;
  const neighbours = (keys: readonly string[]) =>
    keys.flatMap((key) => {
      const other = index.byKey.get(key);
      return other
        ? [
            {
              key,
              name: other.name,
              tone: other.state.tone,
              state: other.state.label,
            },
          ]
        : [];
    });
  return (
    <aside className="gx-node-panel" aria-label={`Resource ${item.name}`}>
      <header>
        <div>
          <strong title={item.key}>{item.name}</strong>
          <small>
            {typeName(item.type)}
            {item.materialized ? ` · ${item.materialized}` : ""}
          </small>
        </div>
        <IconButton icon="close" label="Close panel" onClick={actions.close} />
      </header>
      <StatusPill tone={tone} label={label} />
      <p>{item.description || "No description."}</p>
      {result?.cause ? (
        <div className="gx-error-line">
          <code>{result.cause}</code>
        </div>
      ) : null}
      <div className="gx-panel-actions">
        <Button size="small" onClick={() => go(resourcePath(item.key))}>
          Open
        </Button>
        {index.method === "push" || item.type === "exposure" ? null : (
          <Button
            size="small"
            variant="secondary"
            onClick={() =>
              onRun(
                item.type === "source"
                  ? `source:${item.name}+`
                  : `${item.name}+`,
              )
            }
          >
            <Glyph name="play" size={13} />
            Run with downstream
          </Button>
        )}
      </div>
      <dl>
        {result ? (
          <>
            <dt>Last run</dt>
            <dd>{stamp(result.startedAt)}</dd>
            <dt>Took</dt>
            <dd>{result.seconds.toFixed(1)}s</dd>
          </>
        ) : null}
        <dt>Tests</dt>
        <dd>
          <TestCount counts={item.tests} />
        </dd>
      </dl>
      <FocusButtons name={selectorName(item)} onQuery={actions.query} />
      <Neighbours
        title="Depends on"
        items={neighbours(item.deps)}
        onPick={actions.pick}
      />
      <Neighbours
        title="Used by"
        items={neighbours(index.downstream.get(item.key) ?? [])}
        onPick={actions.pick}
      />
    </aside>
  );
}

export function Lineage({
  index,
  items,
  stateKey,
  openAll,
  focusKey,
  onRun,
  go,
}: {
  index: CatalogIndex;
  items: readonly CatalogResource[];
  stateKey: string;
  openAll?: boolean;
  focusKey?: string;
  onRun: (selection: string) => void;
  go: Go;
}) {
  const of = (key: string) => index.byKey.get(key) as CatalogResource;
  const runButton = (keys: readonly string[], label: string) =>
    index.method === "push" ? null : (
      <Button
        size="small"
        onClick={() =>
          onRun(
            keys
              .map(of)
              .filter((item) => item.type !== "exposure")
              .map(selectorName)
              .join(" "),
          )
        }
      >
        <Glyph name="play" size={13} />
        {label}
      </Button>
    );
  return (
    <Graph
      nodes={items.map((item) => ({
        key: item.key,
        name: item.name,
        group: item.group,
        deps: item.deps,
      }))}
      noun="resources"
      select={index.select}
      reach={index.reach}
      placeholder="Select:  +orders   orders+   tag:finance   source:app"
      help="Type part of a name, or use tag:, source:, resource_type:, path: or exposure:. A plus adds upstream or downstream."
      filters={graphFiltersOf(index.byKey)}
      card={(key) => {
        const item = of(key);
        const { label, tone } = item.state;
        const result = item.last;
        return {
          tone,
          label: `${item.name}, ${label}`,
          content: (
            <>
              <span className="gx-node-name">
                <Mark item={item} size={20} />
                <strong title={item.name}>{item.name}</strong>
              </span>
              <span className="gx-node-state">
                <i className="ax-dot" data-state={tone} />
                {label}
                {result && result.seconds
                  ? ` · ${result.seconds.toFixed(1)}s`
                  : ""}
              </span>
              <span className="gx-node-facts">
                <small>
                  {item.materialized || typeName(item.type).toLowerCase()}
                </small>
                {item.tests.total ? <TestCount counts={item.tests} /> : null}
              </span>
            </>
          ),
        };
      }}
      groupIcon={(keys) => (
        <TypeMark
          type={of(keys[0] ?? "").type}
          size={20}
          brand={logoOf(
            new Set(keys.map((key) => of(key).brand)).size === 1
              ? of(keys[0] ?? "").brand
              : undefined,
          )}
        />
      )}
      panel={(key, actions) => (
        <NodePanel
          index={index}
          item={of(key)}
          actions={actions}
          onRun={onRun}
          go={go}
        />
      )}
      onOpen={(key) => go(resourcePath(key))}
      actions={(shown, narrowed) =>
        narrowed && shown.length <= 60
          ? runButton(shown, `Run selection (${shown.length})`)
          : null
      }
      pickedActions={(picked) => runButton(picked, "Run selected")}
      openAll={openAll}
      stateKey={stateKey}
      focusKey={focusKey}
    />
  );
}
