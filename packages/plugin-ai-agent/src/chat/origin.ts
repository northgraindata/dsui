import { AsyncLocalStorage } from "node:async_hooks";
import type { ChatProvider } from "./transports/types";

/** Where the running turn was asked from, for plugins that answer there later. */
export type ChatOrigin = {
  provider: ChatProvider;
  channelId: string;
  userId: string;
  /** The role the bot acts with. */
  role: string;
  /** Set by a plugin that started the turn itself, to recognise it. */
  ref?: string;
};

const origin = new AsyncLocalStorage<ChatOrigin>();

export const currentOrigin = () => origin.getStore();

export function withOrigin<T>(
  value: ChatOrigin | undefined,
  run: () => Promise<T>,
) {
  return value ? origin.run(value, run) : run();
}
