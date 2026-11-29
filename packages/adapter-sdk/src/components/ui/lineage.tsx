import type {
  LineageData,
  LineageProps,
  LineageSide,
} from "../primitives/lineage";
import { type ComponentProps, componentProps } from "../runtime";
import { WorkbenchIcon } from "./icons";
import { useData } from "./use-data";

function Side({
  client,
  side,
  art,
}: {
  client: ComponentProps["client"];
  side: LineageSide;
  art?: string;
}) {
  return (
    <div className="dsui-lineage-side">
      {side.items.length ? null : <small>{side.empty}</small>}
      {side.items.map((node) => (
        <button
          type="button"
          key={node.path}
          className="dsui-lineage-node"
          onClick={() => client.navigate(node.path)}
        >
          {art ? <img src={art} alt="" width={26} height={26} /> : null}
          <span>
            <strong>{node.name}</strong>
            <small>
              <i data-tone={node.tone ?? "muted"} aria-hidden="true" />
              {node.detail}
            </small>
          </span>
        </button>
      ))}
      {side.more ? <small>{side.more}</small> : null}
    </div>
  );
}

export default function LineageView({ client, node }: ComponentProps) {
  const props = componentProps<LineageProps>(node);
  const { data, error } = useData<LineageData>(client, props?.source);
  if (!props) return null;
  return (
    <section className="dsui-lineage" aria-label={props.title}>
      <h2>{props.title}</h2>
      {error ? <p role="alert">{error}</p> : null}
      {data ? (
        <div className="dsui-lineage-line">
          <Side client={client} side={data.upstream} art={props.art} />
          <span className="dsui-lineage-wire" aria-hidden="true" />
          <div className="dsui-lineage-subject">
            <WorkbenchIcon name={data.subject.icon ?? "database"} size={18} />
            <span>
              <strong>{data.subject.name}</strong>
              <small>{data.subject.detail}</small>
            </span>
          </div>
          <span className="dsui-lineage-wire" aria-hidden="true" />
          <Side client={client} side={data.downstream} art={props.art} />
        </div>
      ) : error ? null : (
        <p aria-busy="true">Loading lineage…</p>
      )}
    </section>
  );
}
