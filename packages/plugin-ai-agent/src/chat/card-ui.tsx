import { React } from "./react";

/** One card the agent drew, drawn again on the server as it is in chat apps. */
function MessageCard({
  conversationId,
  toolId,
  title,
  load,
}: {
  conversationId: string;
  toolId: string;
  title: string;
  load(conversationId: string, toolId: string): Promise<string>;
}) {
  const { useState, useEffect } = React;
  const [source, setSource] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    void load(conversationId, toolId)
      .then((data) => {
        if (active) setSource(`data:image/png;base64,${data}`);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [conversationId, toolId, load]);
  if (failed)
    return <span className="da-card-failed">Could not show {title}</span>;
  return (
    <figure className="da-card" aria-busy={!source}>
      {source ? <img src={source} alt={title} /> : <span />}
    </figure>
  );
}

type Tool = {
  id: string;
  messageId?: string;
  name: string;
  status: string;
  input?: unknown;
};

/** The cards an answer drew, titled for screen readers. */
export function cardsIn(tools: readonly Tool[], messageId: string) {
  return tools.flatMap((tool) => {
    if (
      tool.messageId !== messageId ||
      tool.name !== "show_card" ||
      tool.status !== "completed"
    )
      return [];
    const title =
      tool.input && typeof tool.input === "object" && "title" in tool.input
        ? String(tool.input.title)
        : "a card";
    return [{ id: tool.id, title }];
  });
}

export function MessageCards({
  conversationId,
  cards,
  load,
}: {
  conversationId: string;
  cards: readonly { id: string; title: string }[];
  load(conversationId: string, toolId: string): Promise<string>;
}) {
  if (!cards.length) return null;
  return (
    <div className="da-cards">
      {cards.map((card) => (
        <MessageCard
          key={card.id}
          conversationId={conversationId}
          toolId={card.id}
          title={card.title}
          load={load}
        />
      ))}
    </div>
  );
}
