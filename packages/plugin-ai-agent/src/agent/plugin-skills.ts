import { type PluginContext, z } from "@northgraindata/dsui-plugin-sdk";
import type { Config } from "./model";

/**
 * A plugin offers task guides to the assistant by exposing a resource with
 * this id. The resource answers with the guides that are switched on, so a
 * plugin decides what its users have enabled.
 */
export const AGENT_SKILLS_RESOURCE = "agent-skills";

const skillsSchema = z.object({
  skills: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
        title: z.string().min(1).max(120),
        description: z.string().max(400),
        instructions: z.string().min(1).max(20_000),
      }),
    )
    .max(20),
});

export type PluginSkill = z.output<typeof skillsSchema>["skills"][number] & {
  pluginId: string;
};

/** Plugins that fail or answer oddly are skipped: a guide is never required. */
export async function pluginSkills(
  context: PluginContext<Config>,
): Promise<PluginSkill[]> {
  const plugins = await context.plugins.list();
  const found = await Promise.all(
    plugins
      .filter(({ id, status }) => status === "ready" && id !== context.pluginId)
      .map(async ({ id }) => {
        try {
          const resources = await context.plugins.listResources(id);
          if (
            !resources?.some(({ id: name }) => name === AGENT_SKILLS_RESOURCE)
          )
            return [];
          const answer = skillsSchema.parse(
            await context.plugins.queryResource(id, AGENT_SKILLS_RESOURCE, {}),
          );
          return answer.skills.map((skill) => ({ ...skill, pluginId: id }));
        } catch {
          return [];
        }
      }),
  );
  return found.flat();
}

/** Built-in guides keep their plain ids; a plugin's are named by their plugin. */
export const pluginSkillId = (skill: PluginSkill) =>
  `${skill.pluginId}/${skill.id}`;
