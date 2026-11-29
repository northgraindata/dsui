import type { ComponentClient } from "@northgraindata/dsui-adapter-sdk";

/** Runs an action and answers its data, or throws with its message. */
export async function perform<T>(
  client: ComponentClient,
  actionId: string,
  input: unknown,
): Promise<T> {
  const result = await client.executeAction({ actionId, input });
  if (result.status !== "success")
    throw new Error(result.message ?? "The action failed");
  return result.data as T;
}

export const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Something went wrong";
