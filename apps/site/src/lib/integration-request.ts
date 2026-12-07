const issueTitle = "Integration request: <tool name>";
const issueBody = [
  "### Tool / service",
  "Name of the tool or service:",
  "",
  "### Category",
  "Orchestration / Transformation / Database / Storage / Analytics / Other:",
  "",
  "### How you would use it in DSUI",
  "What workflows, views, or actions would be most useful?",
  "",
  "### Links (optional)",
  "Official website or API / docs URL:",
].join("\n");

/** Pre-filled GitHub issue URL for requesting a new DSUI integration. */
export const integrationRequestUrl = `https://github.com/northgraindata/dsui/issues/new?${new URLSearchParams(
  {
    title: issueTitle,
    labels: "integration-request",
    body: issueBody,
  },
).toString()}`;
