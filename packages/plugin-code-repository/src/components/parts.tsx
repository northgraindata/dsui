import { githubMark, gitlabMark } from "./art";
import { React } from "./react";

export const providerNames = {
  github: "GitHub",
  gitlab: "GitLab",
  local: "Local folder",
} as const;
export type Provider = keyof typeof providerNames;

export function Source({
  provider,
  size = 18,
}: {
  provider: Provider;
  size?: number;
}) {
  return (
    <span className="cr-source" title={providerNames[provider]}>
      {provider === "local" ? (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6h6l2 2h10v11H3z" />
        </svg>
      ) : (
        <img
          src={provider === "github" ? githubMark : gitlabMark}
          alt=""
          width={size}
          height={size}
        />
      )}
    </span>
  );
}

export const statuses: Record<string, { label: string; tone: string }> = {
  idle: { label: "Not fetched", tone: "muted" },
  queued: { label: "Fetching", tone: "running" },
  syncing: { label: "Fetching", tone: "running" },
  ready: { label: "Up to date", tone: "healthy" },
  error: { label: "Fetch failed", tone: "unavailable" },
};

export function State({ tone, label }: { tone: string; label: string }) {
  return (
    <span className="cr-state" data-tone={tone}>
      {label}
    </span>
  );
}

/** "Today 13:05", "Yesterday 09:10" or "Nov 3 09:10". */
export function stamp(value: string | null, now = Date.now()) {
  if (!value) return "Never";
  const time = Date.parse(value);
  const clock = new Date(time).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const day = (at: number) => new Date(at).toDateString();
  if (day(time) === day(now)) return `Today ${clock}`;
  if (day(time) === day(now - 86_400_000)) return `Yesterday ${clock}`;
  return `${new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${clock}`;
}
