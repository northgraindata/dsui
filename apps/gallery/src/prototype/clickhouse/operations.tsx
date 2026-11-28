/*
 * Work ClickHouse finishes after the statement has returned. Mutations and
 * merges stand side by side, so a stuck one shows without scrolling.
 */

import { bytes, millis } from "../shared/format";
import { usePages } from "../shared/list";
import { Row, RowControls } from "../shared/row";
import { stamp } from "../shared/time";
import { Panel } from "../shared/ui";
import { mutationPath, tablePath } from "./issues";
import { Kill, mutationState, partsLeft } from "./mutation";
import { merges, mutations } from "./ops";
import { Bar, Dot, Header } from "./parts";

/** Failing first, then running, then finished with the newest on top. */
const rank = (item: (typeof mutations)[number]) => {
  if (item.failed) return 0;
  return item.done ? 2 : 1;
};
const ordered = [...mutations].sort(
  (a, b) => rank(a) - rank(b) || Number(b.created) - Number(a.created),
);
/** A mutation's own rewrites show under the mutation. */
const combining = merges.filter((item) => !item.mutation);

function Mutations() {
  const { visible, pager } = usePages("ck:mutations", ordered, "");
  return (
    <Panel title="Mutations" flush>
      <div className="ax-table ck-work" data-dsui-scroll>
        {visible.map((item) => {
          const [tone, label] = mutationState(item);
          return (
            <Row key={item.id} to={mutationPath(item.id)}>
              <Dot tone={tone} label={label} />
              <span className="rx-two">
                <strong>{item.table}</strong>
                <code title={item.command}>{item.command}</code>
                {item.failed ? (
                  <em title={item.failed.reason}>{item.failed.reason}</em>
                ) : null}
              </span>
              <span className="rx-two rx-right">
                <span>{stamp(item.created)}</span>
                {item.done ? null : <small>{partsLeft(item)} left</small>}
              </span>
              <RowControls>
                {item.done ? null : <Kill item={item} iconOnly />}
              </RowControls>
            </Row>
          );
        })}
      </div>
      {pager}
    </Panel>
  );
}

function Merges() {
  return (
    <Panel title="Merges" flush>
      {combining.length ? (
        <div className="ax-table ck-work" data-merges="true" data-dsui-scroll>
          {combining.map((item) => (
            <Row key={item.part} to={tablePath(item.table, "Partitions")}>
              <span className="rx-two">
                <strong>{item.table}</strong>
                <small title={item.part}>
                  {item.parts} parts · {bytes(item.size)} · {bytes(item.memory)}{" "}
                  memory
                </small>
                <span className="rx-share">
                  <Bar share={item.progress} label="Progress" />
                  <small>{Math.round(item.progress * 100)}%</small>
                </span>
              </span>
              <span className="rx-right">{millis(item.elapsed * 1000)}</span>
            </Row>
          ))}
        </div>
      ) : (
        <p className="ax-muted rx-pad">No merges are running.</p>
      )}
    </Panel>
  );
}

export function Operations() {
  return (
    <>
      <Header art="merges" title="Operations" />
      <div className="ck-side-by-side">
        <Mutations />
        <Merges />
      </div>
    </>
  );
}
