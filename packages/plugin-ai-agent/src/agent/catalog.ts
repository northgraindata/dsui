import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import type { Config } from "./model";
import {
  AGENT_RULES_RESOURCE,
  AGENT_SKILLS_RESOURCE,
  type PluginSkill,
} from "./plugin-skills";

const MAX_NAMES = 12;
const MAX_SERVICES = 40;
const MAX_LENGTH = 6_000;
const INTERNAL = new Set([AGENT_SKILLS_RESOURCE, AGENT_RULES_RESOURCE]);

const names = (items: readonly string[]) =>
  items.length > MAX_NAMES
    ? `${items.slice(0, MAX_NAMES).join(", ")} and ${items.length - MAX_NAMES} more`
    : items.join(", ");

/**
 * What is installed, one line each, so the model knows where to look before
 * its first call instead of discovering it call by call. The tools stay the
 * source of truth: this is a map, and a plugin that fails to answer is listed
 * by name only.
 */
export async function workspaceCatalog(
  context: PluginContext<Config>,
  skills: readonly PluginSkill[],
): Promise<string> {
  const [plugins, services] = await Promise.all([
    context.plugins.list().catch(() => []),
    context.services
      .list({ limit: MAX_SERVICES })
      .then((page) => page.items)
      .catch(() => []),
  ]);
  const pluginLines = await Promise.all(
    plugins
      .filter(({ id, status }) => status === "ready" && id !== context.pluginId)
      .map(async ({ id, name }) => {
        const [actions, resources] = await Promise.all([
          context.plugins.listActions(id).catch(() => null),
          context.plugins.listResources(id).catch(() => null),
        ]);
        const guides = skills
          .filter((skill) => skill.pluginId === id)
          .map((skill) => `${skill.title}: ${skill.description}`);
        const parts = [
          actions?.length
            ? `does ${names(actions.map((action) => action.id))}`
            : null,
          resources?.length
            ? `reads ${names(
                resources
                  .map((resource) => resource.id)
                  .filter((resource) => !INTERNAL.has(resource)),
              )}`
            : null,
          guides.length ? `guide ${guides.join("; ")}` : null,
        ].filter(Boolean);
        return `- ${name} (${id})${parts.length ? `: ${parts.join("; ")}` : ""}`;
      }),
  );
  const serviceLines = services.map(
    (service) =>
      `- ${service.name} (${service.id}): ${service.adapterName ?? service.adapter}`,
  );
  if (!(pluginLines.length || serviceLines.length)) return "";
  const text = [
    "\n\n# What is here",
    "A map of this workspace, so you know where to look first. Its tools stay the source of truth: read a schema before calling anything.",
    ...(serviceLines.length ? ["Services:", ...serviceLines] : []),
    ...(services.length >= MAX_SERVICES
      ? ["(More services: list_services.)"]
      : []),
    ...(pluginLines.length ? ["Plugins:", ...pluginLines] : []),
  ].join("\n");
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}…` : text;
}
