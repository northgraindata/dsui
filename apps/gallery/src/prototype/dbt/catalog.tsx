/*
 * Everything in the project, as a list or as lineage. Both read the same
 * selection and filters, so switching keeps what was asked for.
 */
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
import {
  Choice,
  Empty,
  Segments,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { Row, RowControls } from "../shared/row";
import { stamp } from "../shared/time";
import { go, IconButton, Panel } from "../shared/ui";
import { brandOfAll } from "./brands";
import { mode } from "./mode";
import {
  copy,
  Header,
  NodeStrip,
  Pill,
  ResourceMark,
  resourcePath,
  stateOf,
  TestCount,
  TypeMark,
  testResults,
  types,
} from "./parts";
import {
  downstream,
  type Resource,
  type ResourceType,
  reach,
  resourceByKey,
  resources,
  select,
} from "./project";
import { RunDialog } from "./run-dialog";
import { causeOf, freshnessByKey, latest } from "./runs";

const statusViews: Record<
  string,
  [label: string, test: (item: Resource) => boolean]
> = {
  failed: [
    "Failed to build",
    (item) => latest.get(item.key)?.result.status === "error",
  ],
  skipped: [
    "Skipped",
    (item) => latest.get(item.key)?.result.status === "skipped",
  ],
  tests: ["With failing tests", (item) => testResults(item.key).fail > 0],
  stale: [
    "Past freshness limit",
    (item) =>
      ["warn", "error", "runtime error"].includes(
        freshnessByKey.get(item.key)?.status ?? "pass",
      ),
  ],
  untested: [
    "Without tests",
    (item) =>
      item.type === "model" &&
      item.materialized !== "ephemeral" &&
      !testResults(item.key).total,
  ],
};

/** Lower is more urgent. A resource with nothing wrong sorts last. */
const urgency = (item: Resource) => {
  const found = Object.entries(statusViews)
    .filter(([view]) => view !== "untested")
    .findIndex(([, [, test]]) => test(item));
  return found < 0 ? Number.MAX_SAFE_INTEGER : found;
};

const graphFilter = (
  id: string,
  label: string,
  tone: string,
  short: (count: number) => string,
  view: string,
): GraphFilter => ({
  id,
  label,
  tone,
  short,
  test: (key) =>
    statusViews[view]?.[1](resourceByKey.get(key) as Resource) ?? false,
});

export const graphFilters: GraphFilter[] = [
  graphFilter("failed", "Failed to build", "failed", () => "failed", "failed"),
  graphFilter(
    "tests",
    "Failing tests",
    "failed",
    (count) => (count === 1 ? "bad test" : "bad tests"),
    "tests",
  ),
  graphFilter("stale", "Stale sources", "up_for_retry", () => "stale", "stale"),
  graphFilter("skipped", "Skipped", "skipped", () => "skipped", "skipped"),
];

const reference = (item: Resource) =>
  item.type === "source"
    ? `{{ source('${item.name.split(".")[0]}', '${item.name.split(".")[1]}') }}`
    : `{{ ref('${item.name}') }}`;

function NodePanel({
  item,
  actions,
  onRun,
}: {
  item: Resource;
  actions: PanelActions;
  onRun: (selection: string) => void;
}) {
  const [label, tone] = stateOf(item);
  const result = latest.get(item.key);
  const neighbour = (key: string) => {
    const other = resourceByKey.get(key) as Resource;
    const [state, otherTone] = stateOf(other);
    return { key, name: other.name, tone: otherTone, state };
  };
  return (
    <aside className="gx-node-panel" aria-label={`Resource ${item.name}`}>
      <header>
        <div>
          <strong title={item.key}>{item.name}</strong>
          <small>
            {types[item.type][0]}
            {item.materialized ? ` · ${item.materialized}` : ""}
          </small>
        </div>
        <IconButton icon="close" label="Close panel" onClick={actions.close} />
      </header>
      <Pill tone={tone} label={label} />
      <p>{item.description || "No description."}</p>
      {result?.result.status === "error" ? (
        <div className="gx-error-line">
          <code>{causeOf(result.result.message)}</code>
        </div>
      ) : null}
      <div className="gx-panel-actions">
        <Button size="small" onClick={() => go(resourcePath(item.key))}>
          Open
        </Button>
        {mode === "push" || item.type === "exposure" ? null : (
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
            <dd>{stamp(result.run.started)}</dd>
            <dt>Took</dt>
            <dd>{result.result.seconds.toFixed(1)}s</dd>
          </>
        ) : null}
        <dt>Tests</dt>
        <dd>
          <TestCount resource={item.key} />
        </dd>
      </dl>
      <FocusButtons
        name={item.type === "source" ? `source:${item.name}` : item.name}
        onQuery={actions.query}
      />
      <Neighbours
        title="Depends on"
        items={item.deps.map(neighbour)}
        onPick={actions.pick}
      />
      <Neighbours
        title="Used by"
        items={(downstream.get(item.key) ?? []).map(neighbour)}
        onPick={actions.pick}
      />
    </aside>
  );
}

export function Lineage({
  items,
  stateKey,
  openAll,
  focusKey,
}: {
  items: readonly Resource[];
  stateKey: string;
  openAll?: boolean;
  focusKey?: string;
}) {
  const [dialog, setDialog] = useState<string>();
  const of = (key: string) => resourceByKey.get(key) as Resource;
  const runButton = (keys: readonly string[], label: string) =>
    mode === "push" ? null : (
      <Button
        size="small"
        onClick={() =>
          setDialog(
            keys
              .map((key) => of(key))
              .filter((item) => item.type !== "exposure")
              .map((item) =>
                item.type === "source" ? `source:${item.name}` : item.name,
              )
              .join(" "),
          )
        }
      >
        <Glyph name="play" size={13} />
        {label}
      </Button>
    );
  return (
    <>
      <Graph
        nodes={items.map((item) => ({
          key: item.key,
          name: item.name,
          group: item.group,
          deps: item.deps,
        }))}
        noun="resources"
        select={select}
        reach={reach}
        placeholder="Select:  fct_invoices+   +fct_mrr   tag:finance   source:stripe"
        help="Type part of a name, or use tag:, source:, resource_type:, path: or exposure:. A plus adds upstream or downstream."
        filters={graphFilters}
        card={(key) => {
          const item = of(key);
          const [label, tone] = stateOf(item);
          const result = latest.get(key)?.result;
          return {
            tone,
            label: `${item.name}, ${label}`,
            content: (
              <>
                <span className="gx-node-name">
                  <ResourceMark item={item} size={20} />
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
                    {item.materialized ?? types[item.type][0].toLowerCase()}
                  </small>
                  {testResults(key).total ? <TestCount resource={key} /> : null}
                </span>
              </>
            ),
          };
        }}
        groupIcon={(keys) => (
          <TypeMark
            type={of(keys[0] ?? "").type}
            size={20}
            brand={brandOfAll(keys)}
          />
        )}
        panel={(key, actions) => (
          <NodePanel item={of(key)} actions={actions} onRun={setDialog} />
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
      {dialog === undefined ? null : (
        <RunDialog selection={dialog} onClose={() => setDialog(undefined)} />
      )}
    </>
  );
}

/** The graph keeps its selection under this key, and the list shares it. */
const SHARED = "dbt:catalog";

export function Catalog({ query }: { query: URLSearchParams }) {
  const wantedType = query.get("type") ?? "";
  const wantedStatus = query.get("status") ?? "";
  const linked = `${wantedType}:${wantedStatus}`;
  const [filters, setFilters] = useRemembered(`dbt:catalog:filters:${linked}`, {
    view: query.get("view") === "lineage" ? "lineage" : "list",
    type: wantedType,
    status: wantedStatus,
    materialized: "",
    tag: "",
  });
  const [text, setText] = useRemembered(`graph:${SHARED}:query`, "");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<string>();
  const change = (next: Partial<typeof filters>) => {
    setSelected(new Set());
    setFilters({ ...filters, ...next });
  };
  const filtered = resources.filter(
    (item) =>
      (!filters.type || item.type === filters.type) &&
      (!filters.status || statusViews[filters.status]?.[1](item)) &&
      (!filters.materialized || item.materialized === filters.materialized) &&
      (!filters.tag || item.tags.includes(filters.tag)),
  );
  const picked = select(text);
  // What needs attention comes first, then the project's own order.
  const rows = filtered
    .filter((item) => !picked || picked.has(item.key))
    .sort((a, b) => urgency(a) - urgency(b));
  const { visible, pager } = usePages(
    "dbt:catalog",
    rows,
    `${JSON.stringify(filters)}${text}`,
  );
  const allChosen =
    visible.length > 0 && visible.every((item) => selected.has(item.key));
  const names = [...selected]
    .map((key) => resourceByKey.get(key) as Resource)
    .map((item) =>
      item.type === "source" ? `source:${item.name}` : item.name,
    );
  const lineage = filters.view === "lineage";
  const controls = (
    <Toolbar>
      <Segments
        label="View"
        value={filters.view}
        onChange={(view) => change({ view })}
        options={[
          { value: "list", label: "List" },
          { value: "lineage", label: "Lineage" },
        ]}
      />
      <Choice
        all="All types"
        value={filters.type}
        options={Object.keys(types)}
        rich={{
          allIcon: <Glyph name="folder" />,
          options: (Object.keys(types) as ResourceType[]).map((type) => ({
            value: type,
            label: types[type][1],
            icon: <TypeMark type={type} />,
          })),
        }}
        onChange={(type) => change({ type })}
      />
      <Choice
        all="Any status"
        value={filters.status}
        options={Object.keys(statusViews)}
        names={Object.fromEntries(
          Object.entries(statusViews).map(([key, [label]]) => [key, label]),
        )}
        onChange={(status) => change({ status })}
      />
      <Choice
        all="Any materialization"
        value={filters.materialized}
        options={unique(resources.map((item) => item.materialized ?? ""))}
        onChange={(materialized) => change({ materialized })}
      />
      <Choice
        all="All tags"
        value={filters.tag}
        options={unique(resources.flatMap((item) => item.tags))}
        onChange={(tag) => change({ tag })}
      />
    </Toolbar>
  );
  if (lineage)
    return (
      <div className="gx-page db-catalog-lineage">
        <h1 className="db-hidden">Catalog</h1>
        {controls}
        <Lineage items={filtered} stateKey={SHARED} />
      </div>
    );
  return (
    <>
      <Header art="assets" title="Catalog" />
      {controls}
      <Toolbar>
        {selected.size ? (
          <div className="db-selection">
            <IconButton
              icon="close"
              label="Clear selection"
              onClick={() => setSelected(new Set())}
            />
            <strong>{selected.size} selected</strong>
            <span className="ax-grow" />
            <Button
              size="small"
              variant="secondary"
              onClick={() => copy(names.join(" "), "Selection")}
            >
              <Glyph name="copy" size={13} />
              Copy as --select
            </Button>
            {mode === "push" ? null : (
              <Button size="small" onClick={() => setDialog(names.join(" "))}>
                <Glyph name="play" size={13} />
                Run selected
              </Button>
            )}
          </div>
        ) : (
          <>
            <label className="ax-search db-query">
              <Glyph name="search" />
              <input
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Select:  fct_invoices+   +fct_mrr   tag:finance   source:stripe"
                aria-label="Selection"
                spellCheck={false}
              />
              {text ? (
                <button
                  type="button"
                  aria-label="Clear selection query"
                  onClick={() => setText("")}
                >
                  <Glyph name="close" size={13} />
                </button>
              ) : null}
            </label>
            <span className="gx-count">
              {rows.length === resources.length
                ? `${rows.length} resources`
                : `${rows.length} of ${resources.length} resources`}
            </span>
          </>
        )}
      </Toolbar>
      <Panel flush>
        <div className="ax-table db-catalog-table" data-dsui-scroll>
          <div className="ax-thead">
            <input
              type="checkbox"
              aria-label="Select all on this page"
              checked={allChosen}
              onChange={() =>
                setSelected(
                  allChosen
                    ? new Set()
                    : new Set(visible.map((item) => item.key)),
                )
              }
            />
            <span />
            <span>Name</span>
            <span>Materialized</span>
            <span>Tests</span>
            <span>Last run</span>
            <span>Recent results</span>
            <span />
          </div>
          {visible.map((item) => {
            const [label, tone] = stateOf(item);
            const result = latest.get(item.key);
            const check = freshnessByKey.get(item.key);
            return (
              <Row
                key={item.key}
                to={resourcePath(item.key)}
                label={`${item.name}, ${label}`}
              >
                <input
                  type="checkbox"
                  aria-label={`Select ${item.name}`}
                  checked={selected.has(item.key)}
                  onClick={(event) => event.stopPropagation()}
                  onChange={() => {
                    const next = new Set(selected);
                    if (!next.delete(item.key)) next.add(item.key);
                    setSelected(next);
                  }}
                />
                <i
                  className="ax-dot"
                  data-state={tone}
                  role="img"
                  aria-label={label}
                />
                <span className="db-name">
                  <ResourceMark item={item} size={24} />
                  <span className="db-two">
                    <strong title={item.name}>{item.name}</strong>
                    <small>{item.group}</small>
                  </span>
                </span>
                <span>
                  {item.materialized ? (
                    <b className="ax-chip-tag">{item.materialized}</b>
                  ) : (
                    <small>{types[item.type][0].toLowerCase()}</small>
                  )}
                </span>
                <TestCount resource={item.key} />
                <span className="db-two">
                  {check ? (
                    <>
                      <span>
                        {check.loadedAt ? stamp(check.loadedAt) : "—"}
                      </span>
                      <small>data loaded</small>
                    </>
                  ) : result ? (
                    <>
                      <span>{stamp(result.run.started)}</span>
                      <small>
                        {label}
                        {result.result.seconds
                          ? ` · ${result.result.seconds.toFixed(1)}s`
                          : ""}
                      </small>
                    </>
                  ) : (
                    <small>—</small>
                  )}
                </span>
                {item.type === "model" ||
                item.type === "snapshot" ||
                item.type === "seed" ? (
                  <NodeStrip node={item.key} />
                ) : (
                  <span className="ax-muted">—</span>
                )}
                <RowControls>
                  <IconButton
                    icon="copy"
                    label={`Copy the reference to ${item.name}`}
                    onClick={() => copy(reference(item), "Reference")}
                  />
                  <IconButton
                    icon="arrow"
                    label={`Show ${item.name} in lineage`}
                    onClick={() => {
                      const name =
                        item.type === "source"
                          ? `source:${item.name}`
                          : item.name;
                      setText(`+${name}+`);
                      change({
                        view: "lineage",
                        type: "",
                        status: "",
                        materialized: "",
                        tag: "",
                      });
                    }}
                  />
                </RowControls>
              </Row>
            );
          })}
        </div>
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => {
              setText("");
              change({ type: "", status: "", materialized: "", tag: "" });
            }}
          />
        )}
      </Panel>
      {dialog === undefined ? null : (
        <RunDialog selection={dialog} onClose={() => setDialog(undefined)} />
      )}
    </>
  );
}
