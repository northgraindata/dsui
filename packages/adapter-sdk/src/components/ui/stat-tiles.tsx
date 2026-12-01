import type { StatTile, StatTilesProps } from "../primitives/stat-tiles";
import { type ComponentProps, componentProps } from "../runtime";
import { LiveDuration } from "./live-duration";
import { StatusDot } from "./status-pill";

export default function StatTilesView({ node, context }: ComponentProps) {
  const props = componentProps<StatTilesProps>(node);
  const value = props ? context?.[props.field] : undefined;
  if (!Array.isArray(value)) return null;
  const tiles = value.filter(
    (item): item is StatTile =>
      item &&
      typeof item.label === "string" &&
      (typeof item.value === "string" || typeof item.value === "number"),
  );
  return (
    <dl className="dsui-stat-tiles">
      {tiles.map((tile) => (
        <div key={tile.label}>
          <dt>{tile.label}</dt>
          <dd>
            {tile.tone ? (
              <StatusDot tone={tile.tone} label={String(tile.value)} />
            ) : null}
            {tile.since ? (
              <LiveDuration startedAt={tile.since} active />
            ) : (
              tile.value
            )}
          </dd>
          {tile.detail ? (
            <p className="dsui-stat-tile-detail">{tile.detail}</p>
          ) : null}
        </div>
      ))}
    </dl>
  );
}
