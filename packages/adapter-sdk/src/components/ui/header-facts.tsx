import type { HeaderFact } from "../primitives/page-header";
import { WorkbenchIcon } from "./icons";
import { positioned } from "./keys";
import { useDisplayPreferences } from "./preferences";
import { shortStamp } from "./record-format";

const isFact = (value: unknown): value is HeaderFact =>
  typeof value === "object" && value !== null && "label" in value;

/** A record's short facts, in one line under its name. */
export function HeaderFacts({ value }: { value: unknown }) {
  const settings = useDisplayPreferences();
  const facts = Array.isArray(value) ? value.filter(isFact) : [];
  if (!facts.length) return null;
  return (
    <div className="dsui-header-facts">
      {positioned(facts).map(({ item, key }) => (
        <span key={key} data-kind={item.kind} data-tone={item.tone}>
          {item.kind === "state" || item.kind === "health" ? (
            <i aria-hidden="true" />
          ) : null}
          {item.kind === "owner" ? (
            <b aria-hidden="true">{item.label.slice(0, 2)}</b>
          ) : null}
          {item.icon ? <WorkbenchIcon name={item.icon} size={13} /> : null}
          {item.label}
          {item.at ? ` ${shortStamp(item.at, settings)}` : ""}
        </span>
      ))}
    </div>
  );
}
