/* The servers that hold the data, and how far each replica has kept up. */
import { Button } from "@northgraindata/dsui-ui";
import { millis } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import {
  Empty,
  Search,
  Segments,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { Row } from "../shared/row";
import { stampSeconds } from "../shared/time";
import { go, Panel } from "../shared/ui";
import { replicaPath, tablePath } from "./issues";
import { clusterHosts, type Replica, replicas, server } from "./ops";
import { Change, Dot, Header, Pill } from "./parts";

const replicaState = (item: Replica): [string, string, string] => {
  if (item.readonly) return ["readonly", "failed", "Read-only"];
  if (item.delay > 300) return ["behind", "up_for_retry", "Behind"];
  return ["ok", "success", "In sync"];
};

function Cluster() {
  return (
    <Panel title={`Cluster ${server.cluster}`}>
      <div className="ck-cluster">
        {unique(clusterHosts.map((host) => String(host.shard))).map((shard) => (
          <section key={shard}>
            <h3>Shard {shard}</h3>
            {clusterHosts
              .filter((host) => String(host.shard) === shard)
              .map((host) => (
                <div key={host.host} data-errors={host.errors > 0}>
                  <Dot
                    tone={host.errors ? "failed" : "success"}
                    label={host.errors ? "Has errors" : "No errors"}
                  />
                  <span>{host.host}</span>
                  <small>
                    {host.errors
                      ? `${host.errors} connection errors`
                      : host.local
                        ? "Connected here"
                        : ""}
                  </small>
                </div>
              ))}
          </section>
        ))}
      </div>
    </Panel>
  );
}

function Replication() {
  const troubled = replicas.some((item) => replicaState(item)[0] !== "ok");
  const [filters, setFilters] = useRemembered("ck:replicas", {
    state: "all",
    text: "",
  });
  const rows = replicas
    .filter(
      (item) =>
        (filters.state === "all" || replicaState(item)[0] === filters.state) &&
        item.table.includes(filters.text.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.readonly) - Number(a.readonly) ||
        b.delay - a.delay ||
        a.table.localeCompare(b.table),
    );
  const { visible, pager } = usePages(
    "ck:replicas",
    rows,
    JSON.stringify(filters),
  );
  const many = (id: string) =>
    replicas.filter((item) => replicaState(item)[0] === id).length;
  return (
    <>
      <Cluster />
      <Toolbar>
        {troubled ? (
          <Segments
            label="State"
            value={filters.state}
            onChange={(state) => setFilters({ ...filters, state })}
            options={[
              { value: "all", label: "All", count: replicas.length },
              {
                value: "readonly",
                label: "Read-only",
                tone: "failed",
                count: many("readonly"),
              },
              {
                value: "behind",
                label: "Behind",
                tone: "up_for_retry",
                count: many("behind"),
              },
            ]}
          />
        ) : null}
        <Search
          label="Search replicated tables"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
      </Toolbar>
      <Panel flush>
        <div className="ax-table ck-replicas" data-dsui-scroll>
          <div className="ax-thead">
            <span />
            <span>Table, replica on {server.host}</span>
            <span>State</span>
            <span>Delay</span>
            <span>Queue</span>
            <span>Active replicas</span>
          </div>
          {visible.map((item) => {
            const [, tone, label] = replicaState(item);
            return (
              <Row key={item.table} to={replicaPath(item.table)}>
                <Dot tone={tone} label={label} />
                <strong>{item.table}</strong>
                <span>{label}</span>
                <span>{item.delay ? millis(item.delay * 1000) : "0 s"}</span>
                <span>{item.queue.length}</span>
                <span className={item.active < item.total ? "rx-bad" : ""}>
                  {item.active} of {item.total}
                </span>
              </Row>
            );
          })}
        </div>
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => setFilters({ state: "all", text: "" })}
          />
        )}
      </Panel>
    </>
  );
}

export function ReplicaPage({ item }: { item: Replica }) {
  const [, tone, label] = replicaState(item);
  const { visible, pager } = usePages(
    `ck:queue:${item.table}`,
    item.queue,
    item.table,
  );
  return (
    <>
      <Header
        art="lineage"
        title={item.table}
        crumbs={[["Cluster", "/cluster"]]}
        meta={
          <>
            <Pill tone={tone} label={label} />
            <span>
              {item.active} of {item.total} replicas active
            </span>
            <span>Delay {item.delay ? millis(item.delay * 1000) : "0 s"}</span>
          </>
        }
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => go(tablePath(item.table))}
            >
              <Glyph name="table" />
              Open table
            </Button>
            <Change
              icon="retry"
              label="Sync replica"
              title={`Sync ${item.table}?`}
              description="Runs SYSTEM SYNC REPLICA, which waits until this replica has processed its queue."
            />
            <Change
              icon="bolt"
              label="Restart replica"
              title={`Restart the replica of ${item.table}?`}
              description="Runs SYSTEM RESTART REPLICA. ClickHouse reconnects to Keeper and reloads the replica's state."
            />
          </>
        }
      />
      {item.error ? <pre className="rx-error">{item.error}</pre> : null}
      <Panel title="Replication queue" flush>
        {item.queue.length ? (
          <>
            <div className="ax-table ck-queue" data-dsui-scroll>
              <div className="ax-thead">
                <span>Task and part</span>
                <span>Created</span>
                <span>Tries</span>
                <span>Postponed</span>
              </div>
              {visible.map((entry) => (
                <div className="ax-tr ax-tr-static" key={entry.part}>
                  <span className="rx-two">
                    <strong>
                      {entry.type}
                      {entry.executing ? (
                        <b className="ck-tag">Executing</b>
                      ) : null}
                    </strong>
                    <small>{entry.part}</small>
                    {entry.error ? <em>{entry.error}</em> : null}
                  </span>
                  <span>{stampSeconds(entry.created)}</span>
                  <span>{entry.tries}</span>
                  <span>{entry.postponed}</span>
                </div>
              ))}
            </div>
            {pager}
          </>
        ) : (
          <p className="ax-muted rx-pad">The queue is empty.</p>
        )}
      </Panel>
    </>
  );
}

export function ClusterPage() {
  return (
    <>
      <Header art="lineage" title="Cluster" />
      <Replication />
    </>
  );
}
