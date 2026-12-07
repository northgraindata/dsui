import { Glyph } from "../shared/glyphs";
import {
  type Provider,
  providerLogos,
  providerNames,
  type Status,
} from "./data";

export function Source({
  provider,
  size = 18,
}: {
  provider: Provider;
  size?: number;
}) {
  const logo = providerLogos[provider];
  return (
    <span className="cd-source" title={providerNames[provider]}>
      {logo ? (
        <img src={logo} alt="" width={size} height={size} />
      ) : (
        <Glyph name="folder" size={size} />
      )}
    </span>
  );
}

const statuses: Record<Status, { label: string; tone: string }> = {
  ready: { label: "Up to date", tone: "success" },
  syncing: { label: "Fetching", tone: "running" },
  failed: { label: "Fetch failed", tone: "failed" },
};

export function State({ status }: { status: Status }) {
  return (
    <span className="cd-state" data-state={statuses[status].tone}>
      {statuses[status].label}
    </span>
  );
}
