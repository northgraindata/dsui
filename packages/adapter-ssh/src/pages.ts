import { definePage, PageHeader } from "@northgraindata/dsui-adapter-sdk";

/** Placeholder until the server views are designed. */
export const overviewPage = definePage({
  path: "/",
  render: () => [PageHeader({ title: "SSH server" })],
});
