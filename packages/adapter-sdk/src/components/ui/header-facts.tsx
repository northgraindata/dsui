import type { HeaderFact } from "../primitives/page-header";
import { WorkbenchIcon } from "./icons";
import { positioned } from "./keys";
import { useDisplayPreferences } from "./preferences";
import { shortStamp } from "./record-format";
import { StatusPill } from "./status-pill";

const isFact = (value: unknown): value is HeaderFact =>
  typeof value === "object" && value !== null && "label" in value;

/** A record's short facts, in one line under its name. */
export function HeaderFacts({
  value,
  onOpen,
}: {
  value: unknown;
  /** Follows a fact's path; without it facts are only read. */
  onOpen?: (path: string) => void;
}) {
  const settings = useDisplayPreferences();
  const facts = Array.isArray(value) ? value.filter(isFact) : [];
  if (!facts.length) return null;
  return (
    <div className="dsui-header-facts">
      {positioned(facts).map(({ item, key }) => {
        const content = (
          <>
            {item.kind === "health" ? <i aria-hidden="true" /> : null}
            {item.kind === "owner" ? (
              <b aria-hidden="true">{item.label.slice(0, 2)}</b>
            ) : null}
            {item.icon ? <WorkbenchIcon name={item.icon} size={13} /> : null}
            {item.label}
            {item.at
              ? ` ${shortStamp(item.at, settings, new Date(), item.seconds)}`
              : ""}
          </>
        );
        const { path } = item;
        if (item.kind === "state")
          return (
            <StatusPill
              key={key}
              tone={item.tone}
              label={`${item.label}${item.at ? ` ${shortStamp(item.at, settings, new Date(), item.seconds)}` : ""}`}
            />
          );
        return path?.startsWith("/") && onOpen ? (
          <button
            type="button"
            className="dsui-link"
            key={key}
            onClick={() => onOpen(path)}
          >
            {content}
          </button>
        ) : (
          <span key={key} data-kind={item.kind} data-tone={item.tone}>
            {content}
          </span>
        );
      })}
    </div>
  );
}
