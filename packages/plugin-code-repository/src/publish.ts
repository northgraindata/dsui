import { PluginRequestError, z } from "@northgraindata/dsui-plugin-sdk";
import type { Config, Connection } from "./model";
import { safePath } from "./paths";
import { remote } from "./providers";

const MAX_FILE_BYTES = 1024 * 1024;

export const draftChangeSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().max(20_000).default(""),
  /** The commit the changes were written against. */
  version: z.string().regex(/^[a-f0-9]{40,64}$/),
  changes: z
    .array(
      z.object({
        path: z.string().min(1).max(512),
        /** `null` deletes the file. */
        content: z.string().max(MAX_FILE_BYTES).nullable(),
      }),
    )
    .min(1)
    .max(100),
});
export type DraftChange = z.output<typeof draftChangeSchema>;

const sha = z.object({ sha: z.string() });
const pull = z.object({ html_url: z.string().url(), number: z.number() });
const tree = z.object({
  truncated: z.boolean(),
  tree: z.array(z.object({ path: z.string(), mode: z.string() })),
});

type Publish = {
  config: Config;
  item: Connection;
  input: DraftChange;
  branchSuffix: string;
  signal: AbortSignal;
};

/**
 * Opens a draft pull request with the given files. It only ever creates a new
 * branch and a draft, so nothing reaches the base branch without a person.
 */
export async function openDraftChange(
  config: Config,
  item: Connection,
  input: DraftChange,
  branchSuffix: string,
  signal: AbortSignal,
): Promise<{ url: string; number: number; branch: string }> {
  const { api: _, ...opened } = await publish(
    { config, item, input, branchSuffix, signal },
    true,
  );
  return opened;
}

/**
 * Puts the files on the base branch through a pull request, merged at once.
 * For work someone agreed may merge itself; branch protection still applies.
 */
export async function mergeChange(
  config: Config,
  item: Connection,
  input: DraftChange,
  branchSuffix: string,
  signal: AbortSignal,
): Promise<{ url: string; number: number; sha: string }> {
  const { api, url, number } = await publish(
    { config, item, input, branchSuffix, signal },
    false,
  );
  let merged: { sha: string };
  try {
    merged = z
      .object({ sha: z.string() })
      .parse(
        await api(
          `/pulls/${number}/merge`,
          { merge_method: "squash", commit_title: input.title },
          "PUT",
        ),
      );
  } catch (error) {
    // The pull request exists; it only waits. Say so, so nobody opens another.
    throw new PluginRequestError(
      `The pull request is open (${url}) but GitHub did not merge it. The repository probably needs an approval or passing checks first: ask a person to approve it${
        error instanceof PluginRequestError ? ` (${error.message})` : ""
      }.`,
    );
  }
  return { url, number, sha: merged.sha };
}

/**
 * Approves a pull request. GitHub does not let the author approve their own,
 * and some repositories need a person's review: then this says so, so the
 * agent can ask for one instead of retrying.
 */
export async function approveChange(
  config: Config,
  item: Connection,
  number: number,
  signal: AbortSignal,
): Promise<{ approved: boolean; reason?: string }> {
  if (item.provider !== "github")
    throw new PluginRequestError(
      "Pull requests are only supported for GitHub repositories",
    );
  const source = await remote(config, item, signal, "write");
  if (!source.token)
    throw new PluginRequestError(
      "Add a GitHub token that can write to this repository",
    );
  const response = await fetch(`${source.base}/pulls/${number}/reviews`, {
    method: "POST",
    signal,
    redirect: "error",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${source.token}`,
    },
    body: JSON.stringify({ event: "APPROVE" }),
  });
  if (response.ok) return { approved: true };
  return {
    approved: false,
    reason:
      response.status === 422 || response.status === 403
        ? "GitHub does not let the author of a pull request approve it, or this token may not review. Ask a person to approve it."
        : `GitHub refused the review (${response.status}). Ask a person to approve it.`,
  };
}

async function publish(
  { config, item, input, branchSuffix, signal }: Publish,
  draft: boolean,
) {
  if (item.provider !== "github")
    throw new PluginRequestError(
      "Pull requests are only supported for GitHub repositories",
    );
  const source = await remote(config, item, signal, "write");
  if (!source.token)
    throw new PluginRequestError(
      "Add a GitHub token that can write to this repository",
    );
  let token = source.token;
  const api = async (
    path: string,
    body?: unknown,
    method = body === undefined ? "GET" : "POST",
  ): Promise<unknown> => {
    const send = () =>
      fetch(`${source.base}${path}`, {
        method,
        signal,
        redirect: "error",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    let response = await send();
    if (response.status === 401 && source.renew) {
      token = await source.renew();
      response = await send();
    }
    if (!response.ok)
      throw new PluginRequestError(
        `GitHub refused the change (${response.status}); check that the token can write to this repository`,
      );
    return response.json();
  };

  const head = z
    .object({ object: sha })
    .parse(await api(`/git/ref/heads/${encodeURIComponent(item.branch)}`));
  if (head.object.sha !== input.version)
    throw new PluginRequestError(
      "The branch moved since these files were read. Start the change again.",
    );
  const current = tree.parse(
    await api(`/git/trees/${input.version}?recursive=1`),
  );
  if (current.truncated)
    throw new PluginRequestError("Repository is too large to publish safely");
  const modes = new Map(current.tree.map((node) => [node.path, node.mode]));
  const folder = safePath(item.folder);
  const entries = await Promise.all(
    input.changes.map(async ({ path, content }) => {
      const file = safePath(path);
      const full = folder ? `${folder}/${file}` : file;
      const mode = modes.get(full) === "100755" ? "100755" : "100644";
      const blob =
        content === null
          ? null
          : sha.parse(await api("/git/blobs", { content, encoding: "utf-8" }))
              .sha;
      return { path: full, mode, type: "blob", sha: blob };
    }),
  );
  const next = sha.parse(
    await api("/git/trees", { base_tree: input.version, tree: entries }),
  );
  const commit = sha.parse(
    await api("/git/commits", {
      message: input.title,
      tree: next.sha,
      parents: [input.version],
    }),
  );
  const slug = input.title
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .slice(0, 40);
  const branch = `dsui/${slug || "change"}-${branchSuffix}`;
  await api("/git/refs", { ref: `refs/heads/${branch}`, sha: commit.sha });
  const opened = pull.parse(
    await api("/pulls", {
      title: input.title,
      body: input.body,
      head: branch,
      base: item.branch,
      draft,
    }),
  );
  return { api, url: opened.html_url, number: opened.number, branch };
}
