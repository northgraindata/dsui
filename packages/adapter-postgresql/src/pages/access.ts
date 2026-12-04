import {
  definePage,
  PageHeader,
  pageArtwork,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { accessRoles } from "../resources/server.js";

export const accessPage = definePage({
  path: "/access",
  render: () => [
    PageHeader({ title: "Access", art: pageArtwork("users") }),
    Table({
      source: accessRoles(),
      variant: "records",
      noun: "role",
      columns: [
        {
          id: "name",
          label: "Role",
          strong: true,
          detail: { field: "roleKind" },
          width: "minmax(180px, 1fr)",
        },
        {
          id: "attributesLabel",
          label: "Attributes",
          width: "minmax(180px, 1fr)",
        },
        { id: "memberLabel", label: "Member of", width: "minmax(160px, 1fr)" },
        { id: "limitLabel", label: "Connection limit", width: "120px" },
      ],
    }),
  ],
});
