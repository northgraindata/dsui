/* The statements the server is running now. */

import { bytes, count, millis } from "../shared/format";
import { Row, RowControls } from "../shared/row";
import { Act, Panel } from "../shared/ui";
import { patternByHash, processes } from "./activity";
import { Bar, oneLine } from "./parts";

export function RunningQueries() {
  if (!processes.length)
    return (
      <Panel>
        <p className="ax-muted">No queries are running.</p>
      </Panel>
    );
  return (
    <Panel flush>
      <div className="ax-table ck-running" data-dsui-scroll>
        <div className="ax-thead">
          <span>Elapsed</span>
          <span>Query</span>
          <span>User</span>
          <span>Rows read</span>
          <span>Memory</span>
          <span />
        </div>
        {processes.map((item) => {
          const share = item.totalRows ? item.readRows / item.totalRows : 0;
          return (
            <Row key={item.id} to={`/queries/patterns/${item.hash}`}>
              <span className="ck-elapsed" data-long={item.elapsed > 60}>
                {millis(item.elapsed * 1000)}
              </span>
              <span className="rx-two">
                <code>
                  {oneLine(patternByHash.get(item.hash)?.sample ?? "")}
                </code>
                <small>{item.id}</small>
              </span>
              <span className="rx-two">
                <span>{item.user}</span>
                <small>{item.client}</small>
              </span>
              <span className="rx-two">
                <span>
                  {count(item.readRows)} of ~{count(item.totalRows)}
                </span>
                <Bar share={share} label={`${Math.round(share * 100)}% read`} />
              </span>
              <span>{bytes(item.memory)}</span>
              <RowControls>
                {/* A read-only connection still cancels queries, as today. */}
                <Act
                  iconOnly
                  icon="stop"
                  label="Kill query"
                  title="Kill this query?"
                  description="ClickHouse is asked to stop it. Rows an insert already wrote stay."
                />
              </RowControls>
            </Row>
          );
        })}
      </div>
    </Panel>
  );
}
