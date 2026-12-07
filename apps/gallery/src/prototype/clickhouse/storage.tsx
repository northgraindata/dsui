/* What takes the space, whether it will run out and what can be freed. */

import { bytes, millis } from "../shared/format";
import { usePages } from "../shared/list";
import { Plot } from "../shared/plot";
import { Row } from "../shared/row";
import { stamp } from "../shared/time";
import { go, Panel } from "../shared/ui";
import { databases, tables } from "./catalog";
import { tablePath } from "./issues";
import { backups, detached, diskHistory, disks } from "./ops";
import { Bar, Change, Header, Pill } from "./parts";

function Disks() {
  return (
    <div className="rx-gauges" data-static="true">
      {disks.map((disk) => {
        const used = disk.total ? (disk.total - disk.free) / disk.total : 0;
        return (
          <div key={disk.name}>
            <span>
              Disk {disk.name} · {disk.type}
            </span>
            <strong>
              {disk.total ? `${Math.round(used * 100)}%` : "No fixed size"}
            </strong>
            <small>
              {disk.total
                ? `${bytes(disk.free)} free of ${bytes(disk.total)}`
                : disk.path}
            </small>
            {disk.total ? (
              <Bar
                share={used}
                tone={used > 0.85 ? "warn" : "accent"}
                label={`${Math.round(used * 100)}% used`}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function ByDatabase() {
  const rows = databases
    .map((database) => {
      const own = tables.filter((item) => item.database === database.name);
      return {
        name: database.name,
        tables: own.length,
        size: own.reduce((sum, item) => sum + item.compressed, 0),
      };
    })
    .sort((a, b) => b.size - a.size);
  const most = Math.max(1, ...rows.map((row) => row.size));
  return (
    <Panel title="By database" flush>
      <div className="ax-table ck-usage" data-dsui-scroll>
        {rows.map((row) => (
          <Row key={row.name} to={`/catalog?database=${row.name}`}>
            <span className="rx-two">
              <strong>{row.name}</strong>
              <small>{row.tables} tables</small>
            </span>
            <Bar share={row.size / most} label="Share of the largest" />
            <span className="rx-right">{bytes(row.size)}</span>
          </Row>
        ))}
      </div>
    </Panel>
  );
}

function Largest() {
  const rows = [...tables]
    .sort((a, b) => b.compressed - a.compressed)
    .slice(0, 7);
  const most = rows[0]?.compressed ?? 1;
  return (
    <Panel
      title="Largest tables"
      aside={
        <button
          type="button"
          className="ax-link"
          onClick={() => go("/catalog")}
        >
          All tables
        </button>
      }
      flush
    >
      <div className="ax-table ck-usage" data-dsui-scroll>
        {rows.map((row) => (
          <Row key={row.key} to={tablePath(row.key)}>
            <span className="rx-two">
              <strong>{row.name}</strong>
              <small>{row.database}</small>
            </span>
            <Bar share={row.compressed / most} label="Share of the largest" />
            <span className="rx-right">{bytes(row.compressed)}</span>
          </Row>
        ))}
      </div>
    </Panel>
  );
}

function Detached() {
  if (!detached.length) return null;
  return (
    <Panel title="Detached parts" flush>
      <div className="ax-table ck-detached" data-dsui-scroll>
        <div className="ax-thead">
          <span>Table and part</span>
          <span>Reason</span>
          <span>Size</span>
          <span>Changed</span>
          <span />
        </div>
        {detached.map((item) => (
          <div className="ax-tr ax-tr-static" key={item.part}>
            <span className="rx-two">
              <strong>{item.table}</strong>
              <small>{item.part}</small>
            </span>
            <span>{item.reason || "Detached by a person"}</span>
            <span>{bytes(item.bytes)}</span>
            <span>{stamp(item.at)}</span>
            <span className="ax-row-actions">
              <Change
                iconOnly
                icon="upload"
                label="Attach part"
                title={`Attach ${item.part}?`}
                description="Its rows return to the table. Attach a broken part only once you know why it was set aside."
              />
              <Change
                iconOnly
                icon="trash"
                label="Delete detached part"
                title={`Delete ${item.part}?`}
                description="The part's files are removed. Its rows cannot be recovered from this server."
              />
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Backups() {
  const { visible, pager } = usePages("ck:backups", backups, "");
  return (
    <Panel title="Backups" flush>
      <div className="ax-table ck-backups" data-dsui-scroll>
        <div className="ax-thead">
          <span>Backup</span>
          <span>Status</span>
          <span>Started</span>
          <span>Took</span>
          <span>Size</span>
        </div>
        {visible.map((item) => (
          <div className="ax-tr ax-tr-static" key={item.id}>
            <span className="rx-two">
              <code>{item.id}</code>
              {item.error ? <em title={item.error}>{item.error}</em> : null}
            </span>
            <Pill
              tone={item.error ? "failed" : "success"}
              label={item.error ? "Failed" : "Created"}
            />
            <span>{stamp(item.started)}</span>
            <span>{millis(item.seconds * 1000)}</span>
            <span>{item.size ? bytes(item.size) : "-"}</span>
          </div>
        ))}
      </div>
      {pager}
    </Panel>
  );
}

export function Storage() {
  return (
    <>
      <Header art="storage" title="Storage" />
      <Disks />
      <Plot
        title="Used on disk default, last 14 days"
        fill
        series={[{ id: "used", label: "Used", show: bytes }]}
        points={diskHistory.map((day) => ({
          id: String(day.at.getTime()),
          at: day.at,
          values: { used: day.used },
          to: "/storage",
          note: `${Math.round((day.used / day.total) * 100)}% of ${bytes(day.total)}`,
        }))}
      />
      <div className="rx-columns">
        <ByDatabase />
        <Largest />
      </div>
      <Detached />
      <Backups />
    </>
  );
}
