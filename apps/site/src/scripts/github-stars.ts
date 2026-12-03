import { roll } from "./roll-number";

const labels = document.querySelectorAll<HTMLElement>("[data-github-stars]");

/*
 * Without a token GitHub allows 60 requests an hour from one address, so the
 * count is kept for an hour and shown again when a request is refused.
 */
const KEY = "dsui:github-stars";
const FRESH_MS = 60 * 60 * 1000;

function remembered(): { value: string; at: number } | undefined {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return stored &&
      typeof stored === "object" &&
      "value" in stored &&
      typeof stored.value === "string" &&
      "at" in stored &&
      typeof stored.at === "number"
      ? { value: stored.value, at: stored.at }
      : undefined;
  } catch {
    return undefined;
  }
}

function remember(value: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ value, at: Date.now() }));
  } catch {
    // Storage can be blocked; the count is then asked for each time.
  }
}

async function starCount(): Promise<string> {
  const kept = remembered();
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.value;
  const response = await fetch(
    "https://api.github.com/repos/northgraindata/dsui",
    { headers: { Accept: "application/vnd.github+json" } },
  );
  if (!response.ok) {
    if (kept) return kept.value;
    throw new Error(`GitHub repository request failed: ${response.status}`);
  }
  const repository: unknown = await response.json();
  if (
    !repository ||
    typeof repository !== "object" ||
    !("stargazers_count" in repository) ||
    typeof repository.stargazers_count !== "number"
  )
    throw new Error("GitHub repository response did not include a star count");
  const value = new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(repository.stargazers_count);
  remember(value);
  return value;
}

starCount()
  .then((stars) => {
    for (const label of labels) roll(label, stars);
  })
  .catch((error: unknown) => {
    console.warn("Unable to load GitHub star count", error);
  });
