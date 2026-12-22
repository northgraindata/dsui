import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import type { Config, Conversation } from "../agent/model";
import { cardAlt, renderCard } from "./render";
import { type Card, cardSchema } from "./schema";

type Tool = Conversation["tools"][number];

export type DrawnCard = {
  toolId: string;
  name: string;
  alt: string;
  png: Buffer;
};

/** The cards one answer showed, in the order the agent drew them. */
export function cardsOf(conversation: Conversation, messageId: string) {
  return conversation.tools.flatMap((tool) => {
    const card = cardOf(tool);
    return card && tool.messageId === messageId ? [{ tool, card }] : [];
  });
}

/** Undefined for any other tool, or a card that did not draw. */
export function cardOf(tool: Tool) {
  if (tool.name !== "show_card" || tool.status !== "completed") return;
  const parsed = cardSchema.safeParse(tool.input);
  return parsed.success ? parsed.data : undefined;
}

/** Service icons that can be drawn without fetching anything. */
async function icons(context: PluginContext<Config>, cards: readonly Card[]) {
  const ids = new Set(
    cards.flatMap((card) => [
      ...(card.serviceId ? [card.serviceId] : []),
      ...(card.type === "lineage"
        ? card.nodes.flatMap((node) => (node.serviceId ? [node.serviceId] : []))
        : []),
    ]),
  );
  const found = new Map<string, string>();
  for (const id of ids) {
    const service = await context.services.get(id).catch(() => undefined);
    if (service?.iconUrl?.startsWith("data:image/"))
      found.set(id, service.iconUrl);
  }
  return found;
}

export async function drawCard(
  context: PluginContext<Config>,
  card: Card,
  now?: Date,
) {
  const found = await icons(context, [card]);
  try {
    return await renderCard(card, { icons: found, now });
  } catch (error) {
    // An icon the renderer cannot read must not cost the whole picture.
    if (!found.size) throw error;
    return renderCard(card, { icons: new Map(), now });
  }
}

/** Draws one answer's cards; one that fails is left out and logged. */
export async function drawCards(
  context: PluginContext<Config>,
  conversation: Conversation,
  messageId: string,
): Promise<DrawnCard[]> {
  const drawn: DrawnCard[] = [];
  for (const [index, { tool, card }] of cardsOf(
    conversation,
    messageId,
  ).entries())
    try {
      drawn.push({
        toolId: tool.id,
        name: `dsui-${card.type}-${index + 1}.png`,
        alt: cardAlt(card),
        png: await drawCard(context, card),
      });
    } catch (error) {
      context.logger.warn("Could not draw a card", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  return drawn;
}
