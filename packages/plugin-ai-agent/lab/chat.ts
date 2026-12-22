// Runs one chat message through the shipped prompt and loop, the way the bridge
// does, and writes everything that happened so it can be read afterwards.

import type { ChatContext } from "../src/agent/agent";
import { AiSdkRuntime } from "../src/agent/agent";
import type { Conversation } from "../src/agent/model";
import { selectModel } from "../src/agent/model-config";
import { isTruncatedEvidence } from "../src/agent/tools";
import { TurnRunner } from "../src/agent/turn";
import { drawCards } from "../src/cards/cards";
import { workspace } from "./workspace";

export type ChatCase = {
  id: string;
  /** What the person typed. */
  say: string;
  /** What was said in the channel just before. `you` is the bot. */
  earlier?: ChatContext["earlier"];
  direct?: boolean;
  /** Returns what is wrong with the run, or nothing. */
  check(run: ChatRun): string[];
};

export type ChatRun = {
  answer: string;
  tools: { name: string; status: string; truncated: boolean; chars: number }[];
  /** Pictures the answer would carry, drawn the way the chat bridge draws them. */
  cards: { name: string; bytes: number }[];
  costUsd: number;
  ms: number;
  error?: string;
  workspace: ReturnType<typeof workspace>;
};

export async function runChat(
  item: ChatCase,
  overrides: Record<string, unknown> = {},
): Promise<ChatRun> {
  const lab = workspace(overrides);
  const turns = new TurnRunner(new AiSdkRuntime(), 60_000);
  const conversation: Conversation = {
    id: crypto.randomUUID(),
    ownerId: "lab",
    title: item.say.slice(0, 40),
    source: {
      provider: "discord",
      channelId: "lab",
      direct: item.direct ?? false,
    },
    serviceIds: [],
    accessedServiceIds: [],
    accessedPluginIds: [],
    status: "idle",
    messages: [],
    tools: [],
  } as unknown as Conversation;
  let cost = 0;
  const started = Date.now();
  const settled = new Promise<Conversation>((resolve) => {
    turns.start(
      lab.context,
      {
        conversation,
        isNew: true,
        ownerId: "chat:discord:lab",
        model: selectModel(lab.context.config),
        message: item.say,
        uploads: [],
        focusServiceIds: [],
        origin: {
          provider: "discord",
          channelId: "lab",
          userId: "lab",
          role: lab.context.config.chat.role,
        },
        chat: {
          provider: "discord",
          channel: "general",
          direct: item.direct ?? false,
          earlier: item.earlier ?? [],
        },
      } as never,
      { onCost: (usd) => (cost = usd), onSettled: resolve },
    );
  });
  const done = await settled;
  const last = done.messages.at(-1);
  // What the bridge would post under the answer.
  const cards = last
    ? await drawCards(lab.context, done, last.id).catch((error) => {
        console.error("cards", error);
        return [];
      })
    : [];
  const answer = last?.text ?? "";
  return {
    answer,
    tools: done.tools.map((tool) => ({
      name: tool.name,
      status: tool.status,
      truncated: isTruncatedEvidence(tool.output),
      chars: JSON.stringify(tool.output ?? null).length,
    })),
    cards: cards.map((card) => ({ name: card.name, bytes: card.png.length })),
    costUsd: cost,
    ms: Date.now() - started,
    error: done.error,
    workspace: lab,
  };
}
