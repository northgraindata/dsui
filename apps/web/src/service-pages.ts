import type { HealthStatus } from "@northgraindata/dsui-core";

/** Returns concrete top-level pages suitable for primary sidebar navigation. */
export function navigablePagePaths(paths: readonly string[]): string[] {
  return paths.filter(
    (path) =>
      !path.includes(":") && (path === "/" || path.split("/").length === 2),
  );
}

export function pageLabel(path: string) {
  if (path === "/") return "Overview";
  if (path === "/data") return "Explorer";
  const segments = path.split("/").filter(Boolean);
  const last = segments.at(-1) ?? "Overview";
  // Below a section is an object, whose name is shown as the tool writes it.
  if (segments.length > 1) return decoded(last);
  const label = last.replaceAll("-", " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function decoded(segment: string) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Converts the server health contract into connection-form feedback. */
export function connectionTestMessage(status: HealthStatus): string {
  if (status.status === "healthy")
    return `Connection healthy${status.latencyMs ? ` · ${status.latencyMs}ms` : ""}`;
  return status.detail ?? "Connection could not be verified";
}

const abbreviations: Record<string, string> = {
  Api: "API",
  Id: "ID",
  Ssl: "SSL",
  Tls: "TLS",
  Url: "URL",
  Uri: "URI",
  Ssh: "SSH",
};

/** A setting's key as a form label. */
export const fieldLabel = (key: string) =>
  key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (letter) => letter.toUpperCase())
    .replace(/\w+/g, (word) => abbreviations[word] ?? word);

/** What a connection's health means, wherever it is shown. */
export const healthLabel: Record<HealthStatus["status"], string> = {
  unavailable: "Unavailable",
  warning: "Needs attention",
  healthy: "Connected",
  unknown: "Status unknown",
};
