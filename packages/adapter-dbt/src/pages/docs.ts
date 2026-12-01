import { definePage } from "@northgraindata/dsui-adapter-sdk";
import { DbtDocs } from "../components.js";

export const docsPage = definePage({
  path: "/docs",
  render: () => [DbtDocs({ id: "" })],
});

export const docsEntryPage = definePage({
  path: "/docs/:docId",
  render: ({ params }) => [DbtDocs({ id: params.docId ?? "" })],
});
