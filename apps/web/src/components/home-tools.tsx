import { useState } from "react";
import type { Adapter } from "../api";
import { DOCS_URL, STARTER_TOOLS } from "../features/adapters/starter-tools";
import { AddAdapterDialog } from "./add-adapter-dialog";
import { ConnectionDialog } from "./connection-dialog";
import { ServiceMark } from "./service-mark";

/** Below this many connections the home still offers tools to connect. */
export const FEW_CONNECTIONS = 4;

export interface ToolCatalog {
  adapters: readonly Adapter[];
  loading: boolean;
  error?: string;
  retry: () => void;
}

/**
 * The tools this instance can connect and has not yet. Only adapters the
 * instance loaded are listed: the rest have to be added to its configuration.
 */
export function ConnectTools({
  tools,
  connected,
  problem,
}: {
  tools: ToolCatalog;
  /** Why the services could not be read, which a configuration can cause. */
  problem?: string;
  /** The adapter of each existing connection. */
  connected: readonly string[];
}) {
  const [selected, setSelected] = useState<Adapter>();
  // The tool whose adapter the reader is adding to the configuration.
  const [adding, setAdding] = useState<string>();
  const offered = tools.adapters.filter(
    (adapter) =>
      adapter.status !== "unavailable" && !connected.includes(adapter.id),
  );
  const first = connected.length === 0;
  const bare = !(tools.loading || tools.error || tools.adapters.length);
  const starter = STARTER_TOOLS.find((tool) => tool.id === adding);
  // Once the instance has loaded it, the next step is to connect it.
  const added = tools.adapters.find(
    (adapter) => adapter.id === adding && adapter.status !== "unavailable",
  );
  const connecting = selected ?? added;
  // With connections on screen, an empty section would only add noise.
  if (!(first || offered.length || adding)) return null;
  return (
    <section aria-labelledby="home-tools" className="home-tools">
      <h2 id="home-tools" className="home-title">
        {first ? "Connect your first tool" : "Connect more tools"}
      </h2>
      {tools.error ? (
        <p role="alert" className="home-message">
          {tools.error}{" "}
          <button type="button" className="home-link" onClick={tools.retry}>
            Try again
          </button>
        </p>
      ) : null}
      <div className="home-grid" aria-busy={tools.loading}>
        {bare
          ? STARTER_TOOLS.map((tool) => (
              <button
                type="button"
                key={tool.id}
                className="home-card home-tool"
                aria-label={`Add ${tool.name}`}
                onClick={() => setAdding(tool.id)}
              >
                <ServiceMark adapter={tool.id} logo={tool.logo} size={46} />
                <span className="home-identity">
                  <strong>{tool.name}</strong>
                  <span className="home-state">{tool.category}</span>
                </span>
              </button>
            ))
          : null}
        {tools.loading && !offered.length && !adding
          ? ["one", "two", "three"].map((key) => <SkeletonCard key={key} />)
          : offered.map((adapter) => (
              <button
                type="button"
                key={adapter.id}
                className="home-card home-tool"
                aria-label={`Connect ${adapter.name}`}
                onClick={() => setSelected(adapter)}
              >
                <ServiceMark
                  adapter={adapter.id}
                  logo={adapter.logo}
                  size={46}
                  fallback="icon"
                />
                <span className="home-identity">
                  <strong>{adapter.name}</strong>
                  {adapter.category === "Other" ? null : (
                    <span className="home-state">{adapter.category}</span>
                  )}
                </span>
              </button>
            ))}
      </div>
      {tools.loading || tools.error ? null : (
        <p className="home-note">
          {bare
            ? "This DSUI instance has no adapters yet. Pick one to see how to add it, or "
            : "Tools set up on this DSUI instance. Add others under "}
          {bare ? (
            <a
              className="home-link"
              href={DOCS_URL}
              target="_blank"
              rel="noreferrer"
            >
              browse all adapters
            </a>
          ) : (
            <>
              <code>adapters</code> in <code>dsui.yaml</code>
            </>
          )}
          .
        </p>
      )}
      {starter && !added ? (
        <AddAdapterDialog
          tool={starter}
          checking={tools.loading}
          problem={problem ?? tools.error}
          onCheck={tools.retry}
          onClose={() => setAdding(undefined)}
        />
      ) : null}
      {connecting ? (
        <ConnectionDialog
          adapter={connecting}
          onClose={() => {
            setSelected(undefined);
            setAdding(undefined);
          }}
        />
      ) : null}
    </section>
  );
}

/** A card's outline while what it holds is being read. */
export function SkeletonCard() {
  return (
    <div className="home-card home-skeleton" aria-hidden="true">
      <i className="home-bone" data-shape="mark" />
      <span className="home-identity">
        <i className="home-bone" data-shape="name" />
        <i className="home-bone" data-shape="state" />
      </span>
    </div>
  );
}
