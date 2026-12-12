/*
 * A table over time: how it grows, and the changes time travel can still go
 * back past, which BigQuery keeps for seven days.
 */
import { count, seeded } from "../shared/format";
import { Plot } from "../shared/plot";
import { type Field, RecordTable } from "../shared/record-table";
import { Tiles } from "../shared/records";
import { RowControls } from "../shared/row";
import { ago, stamp, stampSeconds } from "../shared/time";
import { go, IconButton, Panel } from "../shared/ui";
import { broken } from "./access";
import type { Item } from "./catalog-data";
import { Change, sqlPath } from "./parts";

export function Freshness({ item }: { item: Item }) {
  const quiet = Math.floor(
    (ago(0).getTime() - item.altered.getTime()) / 86_400_000,
  );
  const usual = Math.max(1, Math.round((item.rows ?? 0) / 900));
  const points = Array.from({ length: 30 }, (_, at) => {
    const day = ago((29 - at) * 1440);
    const next = seeded(`${item.key}:day:${at}`);
    const added =
      29 - at < quiet ? 0 : Math.round(usual * (0.7 + next() * 0.6));
    return {
      id: String(day.getTime()),
      at: day,
      values: { rows: added },
      to: "/pipelines",
      note: added ? "rows added" : "nothing arrived",
    };
  });
  return (
    <>
      <Tiles
        items={[
          { label: "Last changed", value: stamp(item.altered) },
          {
            label: "Usually changes",
            value: item.every ? `Every ${item.every} h` : "No clear rhythm",
          },
        ]}
      />
      <Plot
        title="Rows added a day, last 30 days"
        fill
        series={[{ id: "rows", label: "Rows", show: count }]}
        points={points}
      />
    </>
  );
}

interface Edit {
  at: Date;
  what: string;
  by: string;
  added: number;
  removed: number;
}

function editsOf(item: Item): Edit[] {
  const next = seeded(`${item.key}:edits`);
  const quiet = (ago(0).getTime() - item.altered.getTime()) / 60_000;
  const list = Array.from({ length: 12 }, (_, at) => ({
    at: ago(quiet + at * 760),
    what: at % 4 === 3 ? "INSERT" : "MERGE",
    by: at % 4 === 3 ? "Load job" : "dbt-runner",
    added: Math.round(next() * 40_000),
    removed: 0,
  }));
  if (broken && item.name === "fct_orders")
    list.splice(1, 0, {
      at: ago(quiet + 310),
      what: "DELETE",
      by: "jan@acme.com",
      added: 0,
      removed: 1_204_882,
    });
  return list;
}

const before = (item: Item, at: Date) => {
  const when = new Date(at.getTime() - 1_000).toISOString().slice(0, 19);
  const filter = item.requireFilter
    ? `\nWHERE ${item.partitionedBy} >= '2026-11-01'`
    : "";
  return `SELECT *\nFROM \`${item.key}\`\n  FOR SYSTEM_TIME AS OF TIMESTAMP '${when}+00'${filter}\nLIMIT 100`;
};

export function History({ item }: { item: Item }) {
  const fields: Field<Edit>[] = [
    {
      id: "at",
      header: "When",
      width: "160px",
      cell: (edit) => stampSeconds(edit.at),
    },
    {
      id: "what",
      header: "Change",
      width: "minmax(180px, 1fr)",
      cell: (edit) => (
        <span className="rx-two">
          <code>{edit.what}</code>
          <small>{edit.by}</small>
        </span>
      ),
    },
    {
      id: "added",
      header: "Rows added",
      width: "120px",
      cell: (edit) => (edit.added ? `+${count(edit.added)}` : "-"),
    },
    {
      id: "removed",
      header: "Rows removed",
      width: "130px",
      cell: (edit) =>
        edit.removed ? <em className="rx-bad">-{count(edit.removed)}</em> : "-",
    },
    {
      id: "actions",
      width: "76px",
      cell: (edit) => (
        <RowControls>
          <IconButton
            icon="view"
            label="Query the table as it was before"
            onClick={() => go(sqlPath(before(item, edit.at)))}
          />
          <Change
            iconOnly
            icon="history"
            label="Restore as a copy"
            title={`Copy ${item.name} as it was before this change?`}
            description={`Creates ${item.name}_restored. ${item.name} itself is not touched.`}
          />
        </RowControls>
      ),
    },
  ];
  return (
    <Panel flush>
      <RecordTable
        items={editsOf(item)}
        fields={fields}
        keyOf={(edit) => String(edit.at.getTime())}
        minWidth={720}
      />
    </Panel>
  );
}
