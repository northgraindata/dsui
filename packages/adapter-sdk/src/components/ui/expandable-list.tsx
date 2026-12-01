import { Fragment, useState } from "react";
import type { ExpandableListProps } from "../primitives/expandable-list";
import type { TableRowAction } from "../primitives/table";
import { type ComponentProps, componentProps } from "../runtime";
import { WorkbenchIcon } from "./icons";
import { PagedToolbar, RecordPager, usePagedSource } from "./paged";
import {
  isRowActionDisabled,
  matchesWhen,
  performRowAction,
} from "./row-action";
import { StatusPill } from "./status-pill";
import { useAction } from "./use-action";

function Action({
  client,
  row,
  spec,
  done,
}: {
  client: ComponentProps["client"];
  row: Record<string, unknown>;
  spec: TableRowAction;
  done: () => void;
}) {
  const { run, pending, dialog } = useAction();
  return (
    <>
      <button
        type="button"
        disabled={pending || isRowActionDisabled(row, spec.disabledWhen)}
        onClick={() =>
          run({
            id: `action:${spec.label}:${String(row.name)}`,
            label: spec.label,
            confirmation: spec.confirmation,
            values: row,
            destructive: spec.variant === "danger",
            perform: () => performRowAction(client, spec, row, done),
          })
        }
      >
        {spec.icon ? <WorkbenchIcon name={spec.icon} size={14} /> : null}
        {spec.label}
      </button>
      {dialog}
    </>
  );
}

export default function ExpandableListView({ client, node }: ComponentProps) {
  const props = componentProps<ExpandableListProps>(node);
  const paged = usePagedSource(client, props?.source, props?.paged);
  const [open, setOpen] = useState("");
  if (!props) return null;
  return (
    <div className="dsui-expandable-list">
      <PagedToolbar paging={props.paged} paged={paged} />
      <div className="dsui-expandable-panel">
        {paged.error ? <p role="alert">{paged.error}</p> : null}
        {!paged.page ? <p aria-busy="true">Loading…</p> : null}
        {paged.page && !paged.page.items.length ? (
          <p>No extensions match.</p>
        ) : null}
        {paged.page?.items.map((row) => {
          const name = String(row[props.titleField] ?? "");
          const primary = props.actions.filter(
            (action) =>
              action.variant === "primary" && matchesWhen(row, action.when),
          );
          const secondary = props.actions.filter(
            (action) =>
              action.variant !== "primary" && matchesWhen(row, action.when),
          );
          return (
            <Fragment key={name}>
              <div className="dsui-expandable-row">
                <button
                  type="button"
                  className="dsui-expandable-toggle"
                  aria-expanded={open === name}
                  onClick={() => setOpen(open === name ? "" : name)}
                >
                  <WorkbenchIcon
                    name={open === name ? "chevron-down" : "chevron-right"}
                    size={13}
                  />
                  <strong>{name}</strong>
                  <span>{String(row[props.descriptionField] ?? "")}</span>
                </button>
                <StatusPill
                  label={String(row[props.statusField] ?? "")}
                  tone={String(row[props.toneField] ?? "muted")}
                />
                <div className="dsui-expandable-actions">
                  {primary.map((spec) => (
                    <Action
                      key={spec.label}
                      client={client}
                      row={row}
                      spec={spec}
                      done={paged.reload}
                    />
                  ))}
                </div>
              </div>
              {open === name ? (
                <div className="dsui-expandable-details">
                  <dl>
                    {props.facts.map((fact) =>
                      row[fact.field] ? (
                        <div key={fact.field}>
                          <dt>{fact.label}</dt>
                          <dd>{String(row[fact.field])}</dd>
                        </div>
                      ) : null,
                    )}
                  </dl>
                  <div className="dsui-expandable-actions">
                    {secondary.map((spec) => (
                      <Action
                        key={spec.label}
                        client={client}
                        row={row}
                        spec={spec}
                        done={paged.reload}
                      />
                    ))}
                  </div>
                  {row.restartRestriction ? (
                    <small>{String(row.restartRestriction)}</small>
                  ) : null}
                </div>
              ) : null}
            </Fragment>
          );
        })}
        {paged.page ? <RecordPager paged={paged} /> : null}
      </div>
    </div>
  );
}
