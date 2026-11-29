import { useState } from "react";
import type {
  CapacityCard,
  CapacityCardsData,
  CapacityCardsProps,
} from "../primitives/capacity-cards";
import type { TableRowAction } from "../primitives/table";
import { type ComponentProps, componentProps } from "../runtime";
import { ActionMenu } from "./list-menus";
import { matchesWhen, performRowAction } from "./row-action";
import { SpecDialog } from "./spec-dialog";
import { useAction } from "./use-action";
import { useData } from "./use-data";

/** More slots than this are drawn in proportion. */
const SHOWN = 64;

function Slots({ card }: { card: CapacityCard }) {
  const shown = Math.min(card.slots, SHOWN);
  // A pool with any work never looks empty.
  const used = card.running
    ? Math.min(
        shown,
        Math.max(1, Math.round((card.running / card.slots) * shown)),
      )
    : 0;
  return (
    <div className="dsui-capacity-slots" aria-hidden="true">
      {Array.from({ length: shown }, (_, index) => (
        <i
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed slots
          key={index}
          data-used={index < used}
          data-full={card.running >= card.slots}
        />
      ))}
    </div>
  );
}

function CardView({
  client,
  card,
  actions,
  onDialog,
  onDone,
}: {
  client: ComponentProps["client"];
  card: CapacityCard;
  actions: readonly TableRowAction[];
  onDialog: (spec: TableRowAction) => void;
  onDone: () => void;
}) {
  const { run, pending, dialog } = useAction();
  const row = { ...card };
  const offered = actions.filter((spec) => matchesWhen(row, spec.when));
  return (
    <article className="dsui-capacity-card">
      <div>
        <strong>{card.name}</strong>
        <small>{card.description}</small>
      </div>
      {offered.length ? (
        <ActionMenu
          title={card.name}
          row={row}
          actions={offered}
          disabled={pending}
          onRun={(spec) =>
            spec.dialog
              ? onDialog(spec)
              : run({
                  id: `action:${spec.label}:${card.name}`,
                  label: spec.label,
                  confirmation: spec.confirmation,
                  values: row,
                  destructive: spec.variant === "danger",
                  perform: () => performRowAction(client, spec, row, onDone),
                })
          }
        />
      ) : null}
      <Slots card={card} />
      <footer>
        <span>
          <b>{card.running.toLocaleString("en-US")}</b> of{" "}
          {card.slots.toLocaleString("en-US")} running
        </span>
        {card.waiting ? (
          <span data-waiting="">
            {card.waiting.toLocaleString("en-US")} waiting
          </span>
        ) : (
          <span>no queue</span>
        )}
      </footer>
      {dialog}
    </article>
  );
}

export default function CapacityCardsView({
  client,
  node,
  renderNode,
}: ComponentProps) {
  const props = componentProps<CapacityCardsProps>(node);
  const { data, error, reload } = useData<CapacityCardsData>(
    client,
    props?.source,
  );
  const [form, setForm] = useState<{
    spec: TableRowAction;
    card: CapacityCard;
  }>();
  if (!props) return null;
  if (!data)
    return error ? (
      <p role="alert">{error}</p>
    ) : (
      <p aria-busy="true">Loading…</p>
    );
  return (
    <>
      {data.note ? <p className="dsui-paged-note">{data.note}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {data.items.length ? null : (
        <p className="dsui-list-empty">No {props.noun ?? "record"}s yet.</p>
      )}
      <div className="dsui-capacity">
        {data.items.map((card) => (
          <CardView
            key={card.name}
            client={client}
            card={card}
            actions={props.actions ?? []}
            onDialog={(spec) => setForm({ spec, card })}
            onDone={reload}
          />
        ))}
      </div>
      {form?.spec.dialog ? (
        <SpecDialog
          spec={form.spec.dialog}
          values={{ ...form.card }}
          onClose={() => {
            setForm(undefined);
            reload();
          }}
          client={client}
          renderNode={renderNode}
        />
      ) : null}
    </>
  );
}
