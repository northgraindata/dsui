import type {
  SummaryData,
  SummaryItem,
  SummaryListProps,
} from "../primitives/summary-list";
import { type ComponentProps, componentProps } from "../runtime";
import { WorkbenchIcon } from "./icons";
import { LiveDuration } from "./live-duration";
import { useDisplayPreferences } from "./preferences";
import { shortStamp, timeOfDay } from "./record-format";
import { StatusPill } from "./status-pill";
import { useData } from "./use-data";

function Meter({ item }: { item: SummaryItem }) {
  const { value = 0, max = 0 } = item.meter ?? {};
  return (
    <div className="dsui-summary-meter">
      <div>
        <span>{item.title}</span>
        <small>{item.detail}</small>
      </div>
      <i>
        <b
          data-full={max > 0 && value >= max}
          style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }}
        />
      </i>
    </div>
  );
}

function Row({
  client,
  item,
}: {
  client: ComponentProps["client"];
  item: SummaryItem;
}) {
  const settings = useDisplayPreferences();
  const detail = [
    item.at
      ? `${item.atLabel ? `${item.atLabel} ` : ""}${shortStamp(item.at, settings)}`
      : "",
    item.detail,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      type="button"
      className="dsui-summary-row"
      onClick={() => item.path && client.navigate(item.path)}
    >
      {item.pill ? (
        <StatusPill tone={item.pill.tone} label={item.pill.label} />
      ) : null}
      {item.initials ? (
        <span className="dsui-record-avatar" title={item.initials}>
          {item.initials.slice(0, 2)}
        </span>
      ) : null}
      {item.figure ? (
        <span className="dsui-summary-identity">
          {item.mono ? (
            <code>{item.title}</code>
          ) : (
            <strong>{item.title}</strong>
          )}
          <small>{detail}</small>
        </span>
      ) : (
        <>
          {item.mono ? (
            <code>{item.title}</code>
          ) : (
            <strong>{item.title}</strong>
          )}
          <small>{detail}</small>
        </>
      )}
      {item.figure ? (
        <span className="dsui-summary-figure">
          <strong>{item.figure.text}</strong>
          <i>
            <b
              style={{
                width: `${Math.min(100, Math.max(0, item.figure.share * 100))}%`,
              }}
            />
          </i>
        </span>
      ) : item.since ? (
        <time dateTime={item.since}>
          <LiveDuration startedAt={item.since} active />
        </time>
      ) : item.endAt ? (
        <time dateTime={item.endAt}>{timeOfDay(item.endAt, settings)}</time>
      ) : (
        <WorkbenchIcon name="chevron-right" size={14} />
      )}
    </button>
  );
}

export default function SummaryListView({ client, node }: ComponentProps) {
  const props = componentProps<SummaryListProps>(node);
  const { data, error } = useData<SummaryData>(client, props?.source);
  if (!props) return null;
  const meters = data?.items.some((item) => item.meter);
  return (
    <section className="dsui-summary" aria-label={props.title}>
      <header>
        <h2>
          {props.title}
          {data?.count === undefined
            ? ""
            : ` · ${data.count.toLocaleString("en-US")}`}
        </h2>
        {props.link ? (
          <button
            type="button"
            className="dsui-summary-link"
            onClick={() => client.navigate(props.link?.path ?? "/")}
          >
            {props.link.label}
          </button>
        ) : null}
      </header>
      <div className={meters ? "dsui-summary-body" : "dsui-summary-rows"}>
        {error ? <p role="alert">{error}</p> : null}
        {!data && !error ? <p aria-busy="true">Loading…</p> : null}
        {data && !data.items.length ? (
          <p className="dsui-summary-empty">{data.empty}</p>
        ) : null}
        {data?.items.map((item) =>
          item.meter ? (
            <Meter key={item.key} item={item} />
          ) : (
            <Row key={item.key} client={client} item={item} />
          ),
        )}
      </div>
    </section>
  );
}
