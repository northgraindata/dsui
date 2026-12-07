/*
 * Everything in the project, as a list or as lineage. Both read the same
 * selection and filters, so switching keeps what was asked for.
 */

import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { copyText } from "@northgraindata/dsui-adapter-sdk/components/ui/clipboard";
import { Panel } from "@northgraindata/dsui-adapter-sdk/components/ui/panel";
import { History as HistoryStrip } from "@northgraindata/dsui-adapter-sdk/components/ui/run-history";
import { Segments } from "@northgraindata/dsui-adapter-sdk/components/ui/segments";
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { art } from "../art";
import { TYPE_LABELS } from "../docs/shared";
import { Lineage } from "./catalog-lineage";
import {
  type CatalogIndex,
  type Go,
  Mark,
  reference,
  resourcePath,
  selectorName,
  statusViews,
  typeName,
  urgency,
} from "./catalog-shared";
import { Glyph, TypeMark } from "./docs/marks";
import {
  Choice,
  Empty,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "./proto/list";
import { Row, RowControls } from "./proto/row";
import { protoStyles } from "./proto/styles";
import { TestCount } from "./proto/tests";
import { stamp } from "./proto/time";
import { IconButton } from "./proto/ui";
import { RunLauncher } from "./run-actions";
import { useCatalog } from "./use-catalog";

interface CatalogQuery {
  type: string;
  status: string;
  tag: string;
  view: string;
  select: string;
}

const EMPTY: CatalogQuery = {
  type: "",
  status: "",
  tag: "",
  view: "",
  select: "",
};

const TYPES = Object.keys(TYPE_LABELS) as (keyof typeof TYPE_LABELS)[];

/** The graph keeps its selection under this key, and the list shares it. */
const SHARED = "dbt:catalog";

function Catalog({
  client,
  index,
  query,
}: {
  client: ComponentProps["client"];
  index: CatalogIndex;
  query: CatalogQuery;
}) {
  const go: Go = (path) => client.navigate(path);
  const { resources } = index;
  const linked = `${query.type}:${query.status}:${query.tag}:${query.view}`;
  const [filters, setFilters] = useRemembered(`dbt:catalog:filters:${linked}`, {
    view: query.view === "lineage" ? "lineage" : "list",
    type: query.type,
    status: query.status,
    materialized: "",
    tag: query.tag,
  });
  const [text, setText] = useRemembered(`graph:${SHARED}:query`, query.select);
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
  const picked = index.select(text);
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
  const names = [...selected].flatMap((key) => {
    const item = index.byKey.get(key);
    return item ? [selectorName(item)] : [];
  });
  const lineage = filters.view === "lineage";
  const launcher =
    dialog === undefined ? null : (
      <RunLauncher
        client={client}
        selection={dialog}
        onClose={() => setDialog(undefined)}
      />
    );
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
        options={TYPES}
        rich={{
          allIcon: <Glyph name="folder" />,
          // Only the kinds this project has can be chosen.
          options: TYPES.filter((type) =>
            resources.some((item) => item.type === type),
          ).map((type) => ({
            value: type,
            label: TYPE_LABELS[type][1],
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
        <Lineage
          index={index}
          items={filtered}
          stateKey={SHARED}
          onRun={setDialog}
          go={go}
        />
        {launcher}
      </div>
    );
  return (
    <>
      <header className="ax-header">
        <div className="ax-header-row">
          <img
            className="db-art"
            src={art.catalog}
            alt=""
            width={52}
            height={52}
          />
          <div className="ax-header-text">
            <h1>Catalog</h1>
          </div>
        </div>
      </header>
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
              onClick={() => copyText(names.join(" "), "Selection")}
            >
              <Glyph name="copy" size={13} />
              Copy as --select
            </Button>
            {index.method === "push" ? null : (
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
                placeholder="Select:  +orders   orders+   tag:finance   source:app"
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
            const { label, tone } = item.state;
            const result = item.last;
            const check = item.freshness;
            return (
              <Row
                key={item.key}
                open={() => go(resourcePath(item.key))}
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
                  <Mark item={item} size={24} />
                  <span className="db-two">
                    <strong title={item.name}>{item.name}</strong>
                    <small>{item.group}</small>
                  </span>
                </span>
                <span>
                  {item.materialized ? (
                    <b className="ax-chip-tag">{item.materialized}</b>
                  ) : (
                    <small>{typeName(item.type).toLowerCase()}</small>
                  )}
                </span>
                <TestCount counts={item.tests} />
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
                      <span>{stamp(result.startedAt)}</span>
                      <small>
                        {label}
                        {result.seconds
                          ? ` · ${result.seconds.toFixed(1)}s`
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
                  <HistoryStrip value={item.strip} />
                ) : (
                  <span className="ax-muted">—</span>
                )}
                <RowControls>
                  <IconButton
                    icon="copy"
                    label={`Copy the reference to ${item.name}`}
                    onClick={() => copyText(reference(item), "Reference")}
                  />
                  <IconButton
                    icon="arrow"
                    label={`Show ${item.name} in lineage`}
                    onClick={() => {
                      setText(`+${selectorName(item)}+`);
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
      {launcher}
    </>
  );
}

export default function CatalogPage({ client, node }: ComponentProps) {
  const query = {
    ...EMPTY,
    ...(node.kind === "custom"
      ? (node.props.props as Partial<CatalogQuery> | undefined)
      : undefined),
  };
  const { index, error, reload } = useCatalog(client);
  return (
    <div className="dbt-page">
      <style>{protoStyles}</style>
      {index ? (
        <Catalog
          // A different link is a different view, with its own filters.
          key={`${query.type}:${query.status}:${query.tag}:${query.view}:${query.select}`}
          client={client}
          index={index}
          query={query}
        />
      ) : error ? (
        <div className="ax-empty" role="alert">
          {error}{" "}
          <button type="button" className="ax-link" onClick={reload}>
            Try again
          </button>
        </div>
      ) : (
        <p className="ax-empty" role="status">
          Reading the project…
        </p>
      )}
    </div>
  );
}
