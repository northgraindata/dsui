import type { PluginCatalog } from "@northgraindata/dsui-plugin-sdk";
import { links as privateLinks } from "@private-prototypes";
import { useEffect, useState } from "react";
import diagnosticsArt from "../../site/public/assets/ai-diagnostics-icon.webp";
import mcpArt from "../../site/public/assets/mcp-icon.webp";
import notificationsArt from "../../site/public/assets/notifications-icon.webp";

/** Logos for the plugins that declare none of their own. */
const ART: Record<string, string> = {
  "ai-diagnostics-pro": diagnosticsArt,
  "mcp-pro": mcpArt,
  "notifications-pro": notificationsArt,
};

/** Plugins with a prototype to compare with their current page. */
const REDESIGNED: Record<string, string> = {
  "ai-agent": "/plugins/ai-agent/overview?shell=1&design=new",
  "code-repository": "/plugins/code-repository/overview?shell=1&design=new",
  dex: "/plugins/dex/dex?shell=1&design=new",
  health: "/plugins/health/overview?shell=1&design=new",
  monitoring: "/plugins/monitoring/overview?shell=1&design=new",
  "status-pages": "/plugins/status-pages/overview?shell=1&design=new",
};

type Page = PluginCatalog["pages"][number];

const server = import.meta.env.VITE_PLUGIN_SERVER;

/**
 * Every plugin the running DSUI loads, with its pages. The list comes from
 * that server, so this repository never names what a private one contains.
 */
export function PluginIndex() {
  const [catalog, setCatalog] = useState<PluginCatalog>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!server) return;
    fetch("/api/v1/plugins")
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        setCatalog(await response.json());
      })
      .catch((cause: Error) => setError(cause.message));
  }, []);

  if (!server)
    return (
      <section id="plugins">
        <h2>Plugins</h2>
        <p>
          Plugins need a backend. Start the gallery with{" "}
          <code>DSUI_GALLERY_PLUGINS=http://127.0.0.1:4192</code>, pointing at a
          DSUI that loads them.
        </p>
      </section>
    );
  if (error)
    return (
      <p role="alert">
        Plugins: {server} did not answer ({error}).
      </p>
    );
  return catalog?.plugins.map((plugin) => (
    <section key={plugin.id} id={`plugin-${plugin.id}`}>
      <h2>
        {(plugin.iconUrl ?? ART[plugin.id]) ? (
          <img
            className="gallery-logo"
            src={plugin.iconUrl ?? ART[plugin.id]}
            alt=""
          />
        ) : null}
        {plugin.name}
        <span className="gallery-tag">
          plugin{plugin.id.endsWith("-pro") ? " · pro" : ""}
          {plugin.status === "ready" ? "" : ` · ${plugin.status}`}
        </span>
        {(REDESIGNED[plugin.id] ?? privateLinks[plugin.id]) ? (
          <a
            className="gallery-redesign"
            href={REDESIGNED[plugin.id] ?? privateLinks[plugin.id]}
          >
            old / new design
          </a>
        ) : null}
      </h2>
      <PluginPages
        pluginId={plugin.id}
        pages={catalog.pages.filter((page) => page.pluginId === plugin.id)}
        slots={catalog.slots
          .filter((slot) => slot.pluginId === plugin.id)
          .map((slot) => slot.slot)}
      />
    </section>
  ));
}

function PluginPages({
  pluginId,
  pages,
  slots,
}: {
  pluginId: string;
  pages: Page[];
  slots: string[];
}) {
  return (
    <ul>
      {pages.map((page) => (
        <li key={page.id}>
          <code>{page.path}</code>
          {/* A page about one record is reached from its list. */}
          {/[:*]/.test(page.path ?? "") ? (
            <span>{page.title} (open from its list)</span>
          ) : (
            <a href={`/plugins/${pluginId}/${page.id}?shell=1`}>{page.title}</a>
          )}
        </li>
      ))}
      {slots.length ? (
        <li>
          <code>no page</code>
          <span>draws into: {[...new Set(slots)].join(", ")}</span>
          <a href="/?shell=1">open the app</a>
        </li>
      ) : null}
      {pages.length || slots.length ? null : (
        <li>
          <code>no page</code>
          <span>works inside connection forms and settings</span>
          <a href="/settings?shell=1">settings</a>
        </li>
      )}
    </ul>
  );
}
