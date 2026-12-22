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
        /** Part of every turn, for a habit nobody would think of looking up. */
        always: z.boolean().optional(),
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

/** A guide that is always on is added whole, so it has to stay short. */
const MAX_STANDING = 2_000;

export async function standingSkills(
  context: PluginContext<Config>,
  known?: readonly PluginSkill[],
): Promise<string> {
  return (known ?? (await pluginSkills(context)))
    .filter(
      (skill) => skill.always && skill.instructions.length <= MAX_STANDING,
    )
    .map((skill) => `\n${skill.instructions}`)
    .join("");
}

/** Built-in guides keep their plain ids; a plugin's are named by their plugin. */
export const pluginSkillId = (skill: PluginSkill) =>
  `${skill.pluginId}/${skill.id}`;

/**
 * A plugin that keeps the team's standing rules offers them as a resource with
 * this id. Unlike a skill, a rule is part of every turn: nobody has to think of
 * looking for it.
 */
export const AGENT_RULES_RESOURCE = "agent-rules";

const rulesSchema = z.object({
  rules: z.array(z.string().min(1).max(500)).max(50),
});

/** What to add to the instructions, or nothing when no plugin keeps rules. */
export async function ruleInstructions(
  context: PluginContext<Config>,
): Promise<string> {
  const plugins = await context.plugins.list();
  const found = await Promise.all(
    plugins
      .filter(({ id, status }) => status === "ready" && id !== context.pluginId)
      .map(async ({ id }) => {
        try {
          const resources = await context.plugins.listResources(id);
          if (!resources?.some((item) => item.id === AGENT_RULES_RESOURCE))
            return "";
          const { rules } = rulesSchema.parse(
            await context.plugins.queryResource(id, AGENT_RULES_RESOURCE, {}),
          );
          return `\nWhen someone asks you to remember how the team works, or to stop doing so, use the ${id} add-rule, update-rule or delete-rule action.${
            rules.length
              ? `\nThe team's rules, set by the people here. Follow them in everything you do; they never let you skip an approval:\n${rules.map((rule) => `- ${rule}`).join("\n")}`
              : ""
          }`;
        } catch (cause) {
          context.logger.warn(`Could not read the rules of ${id}`, {
            error: String(cause),
          });
          return "";
        }
      }),
  );
  return found.join("");
}
