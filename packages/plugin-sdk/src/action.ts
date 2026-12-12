/**
 * Plugin actions, mirroring the adapter SDK's `defineAction`.
 *
 * A plugin's action is how the browser reaches plugin code: a component calls
 * the action, the host validates the input against the schema, and the handler
 * runs. The one addition over an adapter action is `permission`, because a
 * plugin such as auth decides its own authorization rather than inheriting it
 * from a service connection.
 */
import { z } from "zod";
import { InvalidDefinitionError } from "./shared/errors";

/**
 * The access level a caller needs to invoke an action.
 *
 * - `"inspect"`: reads state, no mutation.
 * - `"execute"`: runs the plugin's work.
 * - `"manage"`: changes configuration, membership, or grants.
 */
export type PluginActionPermission = "inspect" | "execute" | "manage";

/** Browser-safe action reference used after page serialization. */
export type PluginActionReference = {
  readonly actionId: string;
  readonly input?: unknown;
};

/**
 * What running an action would do, told to the person who approves it.
 * It is worked out from the same input the action would run with, so what they
 * read is what happens.
 */
export const actionPreviewSchema = z.object({
  /** The outcome in a few words, such as "Open a draft pull request". */
  title: z.string().trim().min(1).max(200),
  /** Where it happens, such as a repository or a DAG. */
  target: z.string().trim().min(1).max(200).optional(),
  /** Short facts worth checking, such as a branch or a title. */
  details: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        value: z.string().max(2_000),
      }),
    )
    .max(20)
    .default([]),
  /** Files the action would change, each as a unified diff. */
  changes: z
    .array(
      z.object({
        path: z.string().min(1).max(512),
        status: z.enum(["added", "modified", "deleted"]),
        added: z.number().int().min(0),
        removed: z.number().int().min(0),
        diff: z.string(),
      }),
    )
    .max(100)
    .default([]),
});
export type ActionPreview = z.output<typeof actionPreviewSchema>;
export type ActionPreviewInput = z.input<typeof actionPreviewSchema>;

/** An action definition, keeping the caller's context type. */
export type PluginActionDefinition<
  TContext,
  TInput = undefined,
  TOutput = unknown,
> = {
  readonly kind: "action";
  readonly id: string;
  readonly input?: z.ZodTypeAny;
  readonly output?: z.ZodTypeAny;
  readonly permission: PluginActionPermission;
  /**
   * True only when running this loses nothing and can be undone, such as a
   * statistics refresh or an export. An assistant treats every other action as
   * irreversible and asks before running it.
   */
  readonly safe?: boolean;
  /**
   * Describes what `run` would do with this input, without doing it. An
   * assistant shows it to the person it asks before running the action.
   */
  readonly preview?: (
    input: TInput,
    context: TContext,
  ) => ActionPreviewInput | Promise<ActionPreviewInput>;
  readonly run: (
    input: TInput,
    context: TContext,
  ) => TOutput | Promise<TOutput>;
};

/**
 * Defines an action the browser can invoke.
 *
 * @param options.id - Unique within the plugin, e.g. `"create-team"`.
 * @param options.input - Schema validating the caller's input.
 * @param options.output - Schema validating what the handler returns.
 * @param options.permission - Access level required to invoke.
 * @param options.preview - Describes what the handler would do, for approval.
 * @param options.run - The handler; receives validated input and the context.
 * @throws {@link InvalidDefinitionError} for an empty id.
 *
 * @example
 * ```ts
 * export const createTeam = defineAction({
 *   id: "create-team",
 *   input: z.object({ id: teamId, name: z.string().min(1) }),
 *   permission: "manage",
 *   run: async (input, ctx) => ctx.storage.run(...),
 * });
 * ```
 */
export function defineAction<
  TContext,
  TInputSchema extends z.ZodTypeAny = z.ZodUndefined,
  TOutput = unknown,
>(options: {
  id: string;
  input?: TInputSchema;
  output?: z.ZodType<TOutput, z.ZodTypeDef, any>;
  permission?: PluginActionPermission;
  safe?: boolean;
  preview?: (
    input: z.output<TInputSchema>,
    context: TContext,
  ) => ActionPreviewInput | Promise<ActionPreviewInput>;
  run: (
    input: z.output<TInputSchema>,
    context: TContext,
  ) => TOutput | Promise<TOutput>;
}): PluginActionDefinition<TContext, z.output<TInputSchema>, TOutput> {
  if (!options.id)
    throw new InvalidDefinitionError("Action id must be a non-empty string");
  return {
    kind: "action",
    id: options.id,
    ...(options.input ? { input: options.input } : {}),
    ...(options.output ? { output: options.output } : {}),
    // A plugin that declares no permission still performs work, so the default
    // is `execute` rather than the read-only `inspect`.
    permission: options.permission ?? "execute",
    ...(options.safe ? { safe: true } : {}),
    ...(options.preview ? { preview: options.preview } : {}),
    run: options.run,
  };
}
