import type {
  UsageBreakdownData,
  UsageBreakdownProps,
} from "../primitives/usage-breakdown";
import { type ComponentProps, componentProps } from "../runtime";
import { useData } from "./use-data";

export default function UsageBreakdownView({ client, node }: ComponentProps) {
  const props = componentProps<UsageBreakdownProps>(node);
  const { data, error } = useData<UsageBreakdownData>(client, props?.source);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p aria-busy="true">Loading…</p>;
  const maximum = Math.max(1, ...data.items.map((item) => item.value));
  const width = (value: number, total: number) =>
    `${total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0}%`;
  return (
    <section className="dsui-usage-breakdown">
      <header>
        <h2>{data.title}</h2>
        <span>
          {data.usedLabel} of {data.limitLabel}
        </span>
      </header>
      <div className="dsui-usage-track" aria-hidden="true">
        <i style={{ width: width(data.used, data.limit) }} />
      </div>
      {data.items.length ? (
        <dl>
          {data.items.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>
                <div className="dsui-usage-track">
                  <i style={{ width: width(item.value, maximum) }} />
                </div>
              </dd>
              <dd>{item.valueLabel}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
