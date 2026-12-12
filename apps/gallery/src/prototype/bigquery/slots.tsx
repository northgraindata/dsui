/* Whether queries wait: slots in use, and by reservation where there are any. */
import { count } from "../shared/format";
import { Plot } from "../shared/plot";
import { RecordTable } from "../shared/record-table";
import { Bar, Tiles } from "../shared/records";
import { stamp } from "../shared/time";
import { Panel } from "../shared/ui";
import { onDemand } from "./access";
import { reservations, slots } from "./data";

export function SlotLoad() {
  return (
    <>
      {onDemand ? (
        <Tiles
          items={[
            {
              label: "Slots now",
              value: count(slots.at(-1)?.used ?? 0),
              note: "of up to 2,000 shared by the project",
            },
          ]}
        />
      ) : (
        <Panel title="Reservations" flush>
          <RecordTable
            items={reservations}
            fields={[
              {
                id: "name",
                header: "Reservation",
                width: "minmax(180px, 1fr)",
                cell: (item) => (
                  <span className="rx-two">
                    <strong>{item.name}</strong>
                    <small>{item.jobs}</small>
                  </span>
                ),
              },
              {
                id: "baseline",
                header: "Baseline",
                width: "100px",
                cell: (item) => count(item.baseline),
              },
              {
                id: "max",
                header: "Autoscales to",
                width: "120px",
                cell: (item) => count(item.max),
              },
              {
                id: "used",
                header: "In use now",
                width: "200px",
                cell: (item) => (
                  <span className="rx-share">
                    <Bar
                      share={item.used / item.max}
                      tone={item.used / item.max > 0.85 ? "warn" : "accent"}
                      label={`${item.used} of ${item.max} slots`}
                    />
                    <small>{count(item.used)}</small>
                  </span>
                ),
              },
            ]}
            keyOf={(item) => item.name}
            minWidth={640}
          />
        </Panel>
      )}
      <Plot
        title="Slots in use, last 24 hours"
        fill
        series={[
          { id: "used", label: "Slots", show: (v) => count(Math.round(v)) },
        ]}
        points={slots.map((slot) => ({
          id: String(slot.hour.getTime()),
          at: slot.hour,
          values: { used: slot.used },
          to: "/queries",
          note: stamp(slot.hour),
        }))}
      />
    </>
  );
}
