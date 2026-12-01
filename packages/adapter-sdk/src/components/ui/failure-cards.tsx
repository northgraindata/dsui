import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import type {
  FailureCard,
  FailureCardsData,
  FailureCardsProps,
} from "../primitives/failure-cards";
import type { TableRowAction } from "../primitives/table";
import { type ComponentProps, componentProps } from "../runtime";
import { WorkbenchIcon } from "./icons";
import { useDisplayPreferences } from "./preferences";
import { shortStamp } from "./record-format";
import { performRowAction } from "./row-action";
import { History } from "./run-history";
import { useAction } from "./use-action";
import { useData } from "./use-data";

type Client = ComponentProps["client"];

function CardAction({
  client,
  card,
  spec,
  onDone,
}: {
  client: Client;
  card: FailureCard;
  spec: TableRowAction;
  onDone: () => void;
}) {
  const { run, pending, failed, dialog } = useAction();
  return (
    <>
      <button
        type="button"
        className="dsui-record-action"
        aria-label={`${spec.label} ${card.title}`}
        title={spec.label}
        aria-busy={pending}
        data-state={failed ? "error" : undefined}
        disabled={pending}
        onClick={() =>
          run({
            id: `action:${spec.label}:${card.id}`,
            label: spec.label,
            confirmation: spec.confirmation,
            values: card.record,
            destructive: spec.variant === "danger",
            perform: () => performRowAction(client, spec, card.record, onDone),
          })
        }
      >
        <WorkbenchIcon name={spec.icon ?? "retry"} size={15} />
      </button>
      {dialog}
    </>
  );
}

export default function FailureCardsView({ client, node }: ComponentProps) {
  const props = componentProps<FailureCardsProps>(node);
  const { data, error, reload } = useData<FailureCardsData>(
    client,
    props?.source,
  );
  const settings = useDisplayPreferences();
  const [open, setOpen] = useState("");
  if (!props) return null;
  if (!data)
    return error ? (
      <p role="alert">{error}</p>
    ) : (
      <p aria-busy="true">Looking for failures…</p>
    );
  if (!data.total)
    return (
      <section className="dsui-calm">
        <span aria-hidden="true">
          <WorkbenchIcon name="check" size={22} />
        </span>
        <div>
          <h2>{data.calm.title}</h2>
          <p>{data.calm.text}</p>
        </div>
        {data.calm.action ? (
          <Button
            variant="secondary"
            onClick={() => client.navigate(data.calm.action?.path ?? "/")}
          >
            {data.calm.action.label}
          </Button>
        ) : null}
      </section>
    );
  return (
    <section className="dsui-failures" aria-label={data.title}>
      <header>
        <h2>{data.title}</h2>
        <b>{data.total.toLocaleString("en-US")}</b>
        <span className="dsui-toolbar-grow" />
        {data.all && data.total > data.items.length ? (
          <button
            type="button"
            className="dsui-summary-link"
            onClick={() => client.navigate(data.all?.path ?? "/")}
          >
            {data.all.label}
          </button>
        ) : null}
      </header>
      {error ? <p role="alert">{error}</p> : null}
      {data.items.map((card) => (
        <article key={card.id}>
          <div className="dsui-failure-line">
            <button
              type="button"
              className="dsui-failure-main"
              aria-expanded={open === card.id}
              onClick={() => setOpen(open === card.id ? "" : card.id)}
            >
              <span className="dsui-failure-chevron" aria-hidden="true">
                {open === card.id ? "⌄" : "›"}
              </span>
              <span>
                <span className="dsui-failure-title">
                  <strong>{card.title}</strong>
                  {card.streak > 1 ? <b>{card.streak} in a row</b> : null}
                </span>
                <code>{card.cause}</code>
                <small>
                  {[card.at ? shortStamp(card.at, settings) : "", card.detail]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
            </button>
            {card.history.length ? <History value={card.history} /> : <span />}
            <span className="dsui-record-actions">
              <button
                type="button"
                className="dsui-record-action"
                aria-label={`Open ${card.title}`}
                title="Open"
                onClick={() => client.navigate(card.path)}
              >
                <WorkbenchIcon name="external" size={15} />
              </button>
              {props.action ? (
                <CardAction
                  client={client}
                  card={card}
                  spec={props.action}
                  onDone={reload}
                />
              ) : null}
            </span>
          </div>
          {open === card.id ? (
            <pre className="dsui-failure-log">
              {card.log.length ? (
                card.log.map((line, index) => (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: a log only grows
                    key={index}
                    data-error={line === card.cause}
                  >
                    {line}
                  </span>
                ))
              ) : (
                <span>{card.cause}</span>
              )}
            </pre>
          ) : null}
        </article>
      ))}
    </section>
  );
}
