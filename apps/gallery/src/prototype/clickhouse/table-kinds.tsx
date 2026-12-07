/* What only some kinds of table have to show in the list. */

import { bytes, count } from "../shared/format";
import { Row, RowControls } from "../shared/row";
import { stamp } from "../shared/time";
import type { Table } from "./catalog";
import { tablePath } from "./issues";
import { dictionaries, viewFailures } from "./ops";
import { Change, Dot } from "./parts";

export function ViewList({ items }: { items: readonly Table[] }) {
  const rows = items.map((item) => ({
    item,
    failure: viewFailures.find((entry) => entry.view === item.key),
  }));
  return (
    <div className="ax-table ck-views" data-dsui-scroll>
      <div className="ax-thead">
        <span />
        <span>Materialized view</span>
        <span>On inserts into</span>
        <span>Writes to</span>
        <span>Failed runs, 24 h</span>
      </div>
      {rows.map(({ item, failure }) => (
        <Row key={item.key} to={tablePath(item.key, "Lineage")}>
          <Dot
            tone={failure ? "failed" : "success"}
            label={failure ? "Failing" : "No failures"}
          />
          <span className="rx-two">
            <strong>{item.key}</strong>
            {failure ? <em title={failure.reason}>{failure.reason}</em> : null}
          </span>
          <span className="rx-engine">{item.reads[0]}</span>
          <span className="rx-engine">{item.writes}</span>
          <span className={failure ? "rx-bad" : ""}>
            {failure ? count(failure.count) : "0"}
          </span>
        </Row>
      ))}
    </div>
  );
}

const loadStates = {
  LOADED: ["success", "Loaded"],
  FAILED: ["failed", "Failed"],
  LOADING: ["running", "Loading"],
  NOT_LOADED: ["none", "Not loaded"],
} as const;

export function DictionaryList({ items }: { items: readonly Table[] }) {
  const rows = items.flatMap(
    (table) => dictionaries.find((item) => item.key === table.key) ?? [],
  );
  return (
    <div className="ax-table ck-dictionaries" data-dsui-scroll>
      <div className="ax-thead">
        <span />
        <span>Dictionary and source</span>
        <span>Layout</span>
        <span>Elements</span>
        <span>Memory</span>
        <span>Last loaded</span>
        <span />
      </div>
      {rows.map((item) => {
        const [tone, label] = loadStates[item.status];
        return (
          <Row key={item.key} to={tablePath(item.key)}>
            <Dot tone={tone} label={label} />
            <span className="rx-two">
              <strong>{item.key}</strong>
              <small>{item.source}</small>
              {item.error ? <em title={item.error}>{item.error}</em> : null}
            </span>
            <span>{item.type || "-"}</span>
            <span>{item.elements ? count(item.elements) : "-"}</span>
            <span>{item.memory ? bytes(item.memory) : "-"}</span>
            <span>{item.loaded ? stamp(item.loaded) : "never"}</span>
            <RowControls>
              <Change
                iconOnly
                icon="retry"
                label="Reload dictionary"
                title={`Reload ${item.key}?`}
                description="Runs SYSTEM RELOAD DICTIONARY."
              />
            </RowControls>
          </Row>
        );
      })}
    </div>
  );
}
