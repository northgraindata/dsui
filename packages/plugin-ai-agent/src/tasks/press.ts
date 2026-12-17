import { AsyncLocalStorage } from "node:async_hooks";
import type { ChatProvider } from "../chat/transports/types";

/** A real button press being handled, so a provider knows who answered. */
export type Press = {
  provider: ChatProvider;
  channelId: string;
  userId: string;
};

const press = new AsyncLocalStorage<Press>();

export const currentPress = () => press.getStore();

export const withPress = <T>(value: Press, run: () => Promise<T>) =>
  press.run(value, run);
