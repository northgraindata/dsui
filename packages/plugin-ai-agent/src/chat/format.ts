/** Wraps Markdown tables in code blocks, which neither platform renders. */
function fenceTables(markdown: string) {
  const out: string[] = [];
  let fenced = false;
  let table = false;
  for (const line of markdown.split("\n")) {
    if (line.trimStart().startsWith("```")) fenced = !fenced;
    const row = !fenced && line.trimStart().startsWith("|");
    if (row !== table) out.push("```");
    table = row;
    out.push(line);
  }
  if (table) out.push("```");
  return out.join("\n");
}

/** Workspace paths such as `/services/x` lead nowhere from a chat app. */
function unlinkPaths(text: string) {
  return text.replace(/\[([^\]\n]+)\]\(\/[^\s)]*\)/g, "$1");
}

/** Applies `edit` to everything outside code blocks and inline code. */
function outsideCode(text: string, edit: (part: string) => string) {
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, index) => (index % 2 ? part : edit(part)))
    .join("");
}

export function slackText(markdown: string) {
  // Escaping first keeps `<!channel>` and `<@user>` from notifying anyone.
  const escaped = fenceTables(markdown)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return outsideCode(escaped, (part) =>
    unlinkPaths(part)
      // Slack's single asterisks are bold; its italics are underscores.
      .replace(/(?<![*\w])\*(?=\S)([^*\n]*\S)\*(?![*\w])/g, "_$1_")
      .replace(/^#{1,6}\s+(.+)$/gm, "**$1**")
      .replace(/\*\*([^*\n]+)\*\*/g, "*$1*")
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)|]+)\)/g, "<$2|$1>")
      .replace(/^&gt;/gm, ">"),
  );
}

export function discordText(markdown: string) {
  return outsideCode(fenceTables(markdown), unlinkPaths);
}

/** Splits at line breaks, closing and reopening a code block across parts. */
export function splitMessage(text: string, limit: number) {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    const room = limit - 4;
    const newline = rest.lastIndexOf("\n", room);
    const cut = newline > room / 2 ? newline : room;
    let part = rest.slice(0, cut);
    rest = rest.slice(cut).replace(/^\n/, "");
    if ((part.match(/```/g)?.length ?? 0) % 2) {
      part += "\n```";
      rest = `\`\`\`\n${rest}`;
    }
    parts.push(part);
  }
  parts.push(rest);
  return parts;
}
