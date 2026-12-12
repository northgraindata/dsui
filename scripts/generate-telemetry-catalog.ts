import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const packageDirectory = join(root, "packages");
const entries = await readdir(packageDirectory, { withFileTypes: true });
const adapters: string[] = [];
const plugins: string[] = [];
// Pro packages are released from a separate repository, so keep their public
// integration IDs in this catalog alongside the OSS manifest-derived entries.
const proPlugins = ["ai-diagnostics-pro", "auth-pro", "notifications-pro"];

for (const entry of entries) {
  if (!entry.isDirectory()) continue;
  const manifestPath = join(packageDirectory, entry.name, "package.json");
  let manifest: { name?: unknown };
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch {
    continue;
  }
  if (typeof manifest.name !== "string") continue;
  const adapter = /^@northgraindata\/dsui-adapter-(.+)$/u.exec(
    manifest.name,
  )?.[1];
  if (adapter && adapter !== "sdk") adapters.push(adapter);
  const plugin = /^@northgraindata\/dsui-plugin-(.+)$/u.exec(
    manifest.name,
  )?.[1];
  if (plugin && plugin !== "sdk") plugins.push(plugin);
}

const renderList = (name: string, values: string[]) =>
  [
    `export const ${name} = [`,
    ...values.sort().map((value) => `  ${JSON.stringify(value)},`),
    "] as const;",
  ].join("\n");
const lines = [
  "/** Generated from first-party adapter and plugin package manifests. */",
  renderList("OFFICIAL_ADAPTERS", adapters),
  renderList("OFFICIAL_PLUGINS", plugins),
  renderList("OFFICIAL_PRO_PLUGINS", proPlugins),
].join("\n\n");

await writeFile(
  join(packageDirectory, "server/src/telemetry/catalog.generated.ts"),
  `${lines}\n`,
);
