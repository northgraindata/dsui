import type { Conversation } from "../agent/model";

type Tool = Conversation["tools"][number];

/** Files listed by name before the rest are only counted. */
const MAX_LISTED_FILES = 10;

const statusNotes = { added: "new file, ", deleted: "deleted, ", modified: "" };

const words = (value: string) => {
  const text = value.replace(/[-_]/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** "Open a draft pull request in northgrain/analytics". */
export function approvalTitle(tool: Tool, where: string | undefined) {
  const input = Object(tool.input) as Record<string, unknown>;
  const preview = tool.approval?.preview;
  const what = preview?.title ?? words(String(input.actionId ?? tool.name));
  const place = preview?.target ?? where;
  return place ? `${what} in ${place}` : what;
}

/**
 * The question a chat bot posts before an action runs: what it does and why,
 * then what changes. `approvable` is false when the person could not read
 * enough of it to decide.
 */
export function approvalText(
  tool: Tool,
  where: string | undefined,
  maxLength: number,
): { text: string; approvable: boolean } {
  const title = approvalTitle(tool, where);
  const approval = tool.approval;
  const head = [
    `**${title}**?`,
    ...(approval?.summary ? [approval.summary] : []),
  ].join("\n");
  const fits = (text: string) => text.length <= maxLength;
  const preview = approval?.preview;
  if (!preview) {
    const input = Object(tool.input) as Record<string, unknown>;
    const text = `${head}\n\`\`\`\n${JSON.stringify(input.input ?? {}, null, 2)}\n\`\`\``;
    // Nobody approves input they cannot read in full.
    return fits(text)
      ? { text, approvable: true }
      : {
          text: `${head}\nIts input is too long to show here, so it can only be declined. Ask in DSUI to review it there.`,
          approvable: false,
        };
  }
  const details = preview.details.map(
    ({ label, value }) =>
      `${label}: ${value.includes("\n") ? `\n> ${value.replaceAll("\n", "\n> ")}` : value}`,
  );
  const listed = preview.changes.slice(0, MAX_LISTED_FILES);
  const files = listed.map(
    ({ path, status, added, removed }) =>
      `\`${path}\` ${statusNotes[status]}+${added} −${removed}`,
  );
  const more = preview.changes.length - listed.length;
  if (more > 0) files.push(`and ${more} more ${more === 1 ? "file" : "files"}`);
  // Each file once, with its diff under it.
  const withDiffs = [
    ...listed.map((change, index) =>
      change.diff
        ? `${files[index]}\n\`\`\`\n${change.diff}\n\`\`\``
        : files[index],
    ),
    ...files.slice(listed.length),
  ];
  // The longest version that fits: everything, then without the diffs, then
  // without a long description.
  const shortDetails = preview.details.map(
    ({ label, value }) =>
      `${label}: ${value.length > 200 || value.includes("\n") ? `${value.slice(0, 200).replaceAll("\n", " ")}…` : value}`,
  );
  const candidates = [
    [head, ...details, ...withDiffs],
    [head, ...details, ...files],
    [head, ...shortDetails, ...files],
  ].map((parts) => parts.join("\n"));
  const text = candidates.find(fits) ?? candidates.at(-1) ?? head;
  return { text: text.slice(0, maxLength), approvable: true };
}
