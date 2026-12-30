import { PluginRequestError, z } from "@northgraindata/dsui-plugin-sdk";

/** Fetch a fresh token this long before the cached one expires. */
const EXPIRY_MARGIN_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

const responseSchema = z.object({
  token: z.string().min(1),
  expiresAt: z.string().datetime(),
});

/** Where short-lived GitHub tokens come from, instead of a token kept in the configuration. */
export interface GithubTokenSource {
  /** Asked for a token with the owner as `?owner=`. HTTPS, or loopback for development. */
  url: string;
  /** Sent as a bearer token to prove the request comes from this instance. */
  secret: string;
}

const cache = new Map<string, { token: string; expiresAt: number }>();

const keyOf = (
  source: GithubTokenSource,
  owner: string,
  access: GithubAccess,
) => `${source.url}\0${owner}\0${access}`;

export type GithubAccess = "read" | "write";

/** Forget a token, e.g. because GitHub refused it before the time it was said to last. */
export function forgetGithubToken(
  source: GithubTokenSource,
  owner: string,
  access: GithubAccess = "read",
) {
  cache.delete(keyOf(source, owner, access));
}

/** For tests: every cached token. */
export function clearGithubTokens() {
  cache.clear();
}

/**
 * A GitHub token for repositories of `owner`. It is kept until shortly before
 * it expires, so a fetch of many repositories asks once, and asked again when
 * it runs out. The secret is never put in an error message.
 */
export async function githubToken(
  source: GithubTokenSource,
  owner: string,
  signal: AbortSignal,
  access: GithubAccess = "read",
): Promise<string> {
  const key = keyOf(source, owner, access);
  const cached = cache.get(key);
  if (cached && cached.expiresAt - EXPIRY_MARGIN_MS > Date.now())
    return cached.token;

  const url = new URL(source.url);
  url.searchParams.set("owner", owner);
  // Without this the service hands out a token that can only read.
  if (access === "write") url.searchParams.set("access", access);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { authorization: `Bearer ${source.secret}` },
      redirect: "error",
      signal: AbortSignal.any([
        signal,
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ]),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    // Retried later by the fetch schedule: the broker may just be unreachable.
    throw new Error("Could not reach the GitHub token service");
  }
  if (access === "write" && response.status === 403) {
    const refusal = z
      .object({ reason: z.string() })
      .safeParse(await response.json().catch(() => null));
    throw new PluginRequestError(
      refusal.data?.reason === "not-granted"
        ? "The DSUI Cloud GitHub App may not write to this account yet. An owner has to accept its permissions on GitHub."
        : "Pull requests are not allowed for this repository. Turn on Allow PRs for it in DSUI Cloud, under Code repositories.",
    );
  }
  if (
    response.status === 401 ||
    response.status === 403 ||
    response.status === 404
  )
    throw new PluginRequestError(
      "GitHub is not connected for this repository owner. Connect it again in DSUI Cloud.",
    );
  if (!response.ok)
    throw new Error(`The GitHub token service answered ${response.status}`);
  const parsed = responseSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (!parsed.success)
    throw new Error("The GitHub token service sent an unexpected answer");
  cache.set(key, {
    token: parsed.data.token,
    expiresAt: Date.parse(parsed.data.expiresAt),
  });
  return parsed.data.token;
}
