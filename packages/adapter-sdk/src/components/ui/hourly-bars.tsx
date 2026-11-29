import { Tooltip } from "@northgraindata/dsui-ui";
import type {
  HourlyBarsData,
  HourlyBarsProps,
} from "../primitives/hourly-bars";
import { type ComponentProps, componentProps } from "../runtime";
import { useDisplayPreferences } from "./preferences";
import { shortStamp, timeOfDay } from "./record-format";
import { useData } from "./use-data";

/** The tallest bar; the rest are drawn in proportion to the busiest hour. */
const HEIGHT = 116;

export default function HourlyBarsView({ client, node }: ComponentProps) {
  const props = componentProps<HourlyBarsProps>(node);
  const { data, error } = useData<HourlyBarsData>(client, props?.source);
  const settings = useDisplayPreferences();
  if (!props) return null;
  const hours = data?.hours ?? [];
  const most = Math.max(1, ...hours.map((h) => h.succeeded + h.failed));
  // A hour with any run is always visible.
  const height = (count: number) =>
    count ? Math.max(3, Math.round((count / most) * HEIGHT)) : 0;
  return (
    <section className="dsui-summary" aria-label={props.title}>
      <header>
        <h2>{props.title}</h2>
        <span className="dsui-hours-legend">
          <i data-tone="healthy" />
          Succeeded
          <i data-tone="unavailable" />
          Failed
        </span>
      </header>
      <div className="dsui-summary-body">
        {error ? <p role="alert">{error}</p> : null}
        {data ? (
          <div className="dsui-hours">
            {hours.map((hour, index) => {
              const label = `${shortStamp(hour.at, settings)}: ${hour.succeeded} succeeded, ${hour.failed} failed`;
              return (
                <div key={hour.at}>
                  <Tooltip label={label}>
                    <button type="button" aria-label={label}>
                      {hour.failed ? (
                        <i
                          data-tone="unavailable"
                          style={{ height: height(hour.failed) }}
                        />
                      ) : null}
                      <i
                        data-tone="healthy"
                        style={{ height: height(hour.succeeded) }}
                      />
                    </button>
                  </Tooltip>
                  <time>
                    {index % 3 === 0 ? timeOfDay(hour.at, settings) : ""}
                  </time>
                </div>
              );
            })}
          </div>
        ) : error ? null : (
          <p aria-busy="true">Counting runs…</p>
        )}
        {data?.note ? <p className="dsui-paged-note">{data.note}</p> : null}
      </div>
    </section>
  );
}
