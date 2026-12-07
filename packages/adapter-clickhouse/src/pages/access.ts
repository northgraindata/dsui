import {
  definePage,
  PageHeader,
  pageArtwork,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { accessRoles, accessUsers } from "../resources/server.js";

export const accessPage = definePage({
  path: "/access",
  render: () => [
    PageHeader({ title: "Access", art: pageArtwork("users") }),
    Tabs({
      items: [
        {
          label: "Users",
          content: Table({
            source: accessUsers(),
            variant: "records",
            noun: "user",
            columns: [
              {
                id: "name",
                label: "User",
                strong: true,
                width: "minmax(160px, 1fr)",
              },
              { id: "rolesLabel", label: "Roles", width: "minmax(160px, 1fr)" },
              { id: "auth", label: "Signs in with", width: "130px" },
              { id: "hosts", label: "May connect from", width: "150px" },
              { id: "storage", label: "Defined in", width: "120px" },
            ],
          }),
        },
        {
          label: "Roles",
          content: Table({
            source: accessRoles(),
            variant: "records",
            noun: "role",
            columns: [
              {
                id: "name",
                label: "Role",
                strong: true,
                width: "minmax(200px, 1fr)",
              },
              { id: "storage", label: "Defined in", width: "140px" },
            ],
          }),
        },
      ],
    }),
  ],
});
