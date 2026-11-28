/* Maintenance under way, shown beside the sessions that run now. */
import { millis } from "../shared/format";
import { type Field, RecordTable } from "../shared/record-table";
import { Bar } from "../shared/records";
import { Panel } from "../shared/ui";
import { itemByKey, items } from "./catalog-data";
import { minutesSince, objectPath } from "./parts";
import { progress } from "./server";

type Work = (typeof progress)[number];

/** A partition has no page of its own, so it leads to its table's list. */
function pathOf(work: Work) {
  if (itemByKey.has(work.table)) return objectPath(work.table);
  const partition = work.table.split(".").slice(1).join(".");
  const parent = items.find((item) =>
    item.partitions.some((entry) => entry.name === partition),
  );
  return parent ? objectPath(parent.key, "Partitions") : "/catalog";
}

const fields: Field<Work>[] = [
  {
    id: "what",
    width: "minmax(0, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>
          {item.kind} · {item.table.split(".").slice(1).join(".")}
        </strong>
        <small>{item.phase}</small>
      </span>
    ),
  },
  {
    id: "progress",
    width: "minmax(140px, 260px)",
    cell: (item) => (
      <span className="rx-share">
        <Bar share={item.done} label="Progress" />
        <small>{Math.round(item.done * 100)}%</small>
      </span>
    ),
  },
  {
    id: "for",
    width: "72px",
    cell: (item) => (
      <span className="rx-right">
        {millis(minutesSince(item.since) * 1000)}
      </span>
    ),
  },
];

/** Nothing is shown while no maintenance runs. */
export function Maintenance() {
  if (!progress.length) return null;
  return (
    <Panel title="Maintenance in progress" flush>
      <RecordTable
        className="pg-work"
        items={progress}
        fields={fields}
        keyOf={(item) => item.id}
        to={pathOf}
        minWidth={520}
        headless
      />
    </Panel>
  );
}
