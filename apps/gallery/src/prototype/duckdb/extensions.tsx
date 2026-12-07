/* DuckDB's extensions, and what restarting the session would change. */
import { ExtensionList, type ExtensionRow } from "../shared/extension-list";
import { Act } from "../shared/ui";
import { connection } from "./access";
import { type Extension, extensions } from "./instance";
import { Header } from "./parts";

const stateOf = (item: Extension) => {
  if (item.loaded) return "loaded";
  return item.installed ? "installed" : "available";
};

/** Why DuckDB cannot give an extension up while it runs. */
function keeps(item: Extension) {
  if (item.mode === "Built in") return "It is part of DuckDB.";
  return connection === "quack"
    ? "It runs on the server, which DSUI cannot restart."
    : "";
}

function Restarting({ item }: { item: Extension }) {
  const reason = keeps(item);
  if (reason) return <small>{reason}</small>;
  return (
    <span className="rx-buttons">
      <Act
        icon="retry"
        label="Reload"
        title={`Reload ${item.name}?`}
        description="DuckDB cannot unload an extension, so DSUI restarts the database session and loads the others again. Settings, temporary tables and anything running are lost."
      />
      <Act
        icon="stop"
        label="Unload"
        title={`Unload ${item.name}?`}
        description="DuckDB cannot unload an extension, so DSUI restarts the database session without it. Settings, temporary tables and anything running are lost."
      />
    </span>
  );
}

const row = (item: Extension): ExtensionRow => ({
  name: item.name,
  description: item.description,
  state: stateOf(item),
  facts: (
    [
      ["Version", item.version],
      ["Source", item.mode === "Built in" ? "Built in" : item.from],
    ] as [string, string][]
  ).filter(([, value]) => value),
  action: item.loaded ? null : item.installed ? (
    <Act
      icon="play"
      label="Load"
      title={`Load ${item.name}?`}
      description="Its functions and types become available in this session."
    />
  ) : (
    <Act
      icon="download"
      label="Install"
      title={`Install ${item.name}?`}
      description="DuckDB downloads the extension from its core repository and keeps it on the machine that runs the database."
    />
  ),
  more: item.loaded ? <Restarting item={item} /> : undefined,
});

export function Extensions() {
  return (
    <>
      <Header art="artifacts" title="Extensions" />
      <ExtensionList
        id="dk"
        items={extensions.map(row)}
        states={{
          loaded: { label: "Loaded", tone: "success", icon: "check" },
          installed: {
            label: "Installed",
            tone: "running",
            icon: "download",
          },
          available: { label: "Not installed", tone: "none", icon: "plus" },
        }}
      />
    </>
  );
}
