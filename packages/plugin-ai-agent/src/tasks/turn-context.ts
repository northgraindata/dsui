import { AsyncLocalStorage } from "node:async_hooks";

/**
 * What the running turn is, told to plugins it calls so none of it has to come
 * from the model.
 */
export type CurrentTurn = {
  conversationId: string;
  /** The user message this turn answers. */
  messageId: string;
  /** In a task step only: the person it acts for, confirmed by the provider. */
  principalId?: string;
};

const turn = new AsyncLocalStorage<CurrentTurn>();

export const currentTurn = () => turn.getStore();

export const withTurn = <T>(value: CurrentTurn, run: () => Promise<T>) =>
  turn.run(value, run);
