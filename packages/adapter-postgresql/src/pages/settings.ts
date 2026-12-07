import {
  definePage,
  Form,
  PageHeader,
  pageArtwork,
  Table,
  TextInput,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { resetSetting, setSetting } from "../actions/admin.js";
import { settingsPageItems } from "../resources/server.js";

const settingValueSchema = z.object({
  name: z.string().min(1),
  value: z.string(),
});

export const settingsPage = definePage({
  path: "/settings",
  render: () => [
    PageHeader({ title: "Settings", art: pageArtwork("deployment") }),
    Table({
      source: settingsPageItems({}),
      variant: "records",
      noun: "setting",
      columns: [
        {
          id: "name",
          label: "Setting",
          mono: true,
          strong: true,
          detail: { field: "description" },
          width: "minmax(240px, 1.3fr)",
        },
        {
          id: "displayValue",
          label: "Value",
          mono: true,
          width: "minmax(130px, 1fr)",
        },
        { id: "context", label: "Context", width: "120px" },
      ],
      paged: {
        search: "Search settings",
        filters: [{ param: "category", label: "Every category", options: [] }],
        pageSize: 25,
      },
      rowActions: [
        {
          label: "Change",
          icon: "edit",
          dialog: {
            title: "Change {name}",
            description:
              "Runs ALTER SYSTEM SET and reloads configuration. Settings with postmaster context require a server restart.",
            content: Form({
              schema: settingValueSchema,
              fields: [
                TextInput({
                  name: "name",
                  label: "Setting",
                  value: { field: "name" },
                }),
                TextInput({
                  name: "value",
                  label: "Value",
                  value: { field: "value" },
                }),
              ],
              onSubmit: setSetting,
              submitLabel: "Save",
            }),
          },
        },
        {
          label: "Reset",
          icon: "reload",
          action: resetSetting,
          input: { name: "name" },
          confirmation: {
            title: "Reset {name}?",
            description:
              "Runs ALTER SYSTEM RESET and reloads configuration to return to the default value.",
            confirmLabel: "Reset",
          },
        },
      ],
    }),
  ],
});
