import {
  Button,
  definePage,
  Form,
  PageHeader,
  pageArtwork,
  Select,
  Table,
  Tabs,
  TextInput,
} from "@northgraindata/dsui-adapter-sdk";
import {
  resetSetting,
  setSetting,
  setSettingInput,
} from "../actions/config.js";
import { installExtension, loadExtension } from "../actions/extensions.js";
import {
  createSecret,
  createSecretInput,
  dropSecret,
} from "../actions/secrets.js";
import { functions, types } from "../resources/catalog.js";
import { settingsPageItems } from "../resources/config.js";
import { extensions } from "../resources/extensions.js";
import { secrets } from "../resources/secrets.js";

export const settingsPage = definePage({
  path: "/settings",
  render: () => [
    PageHeader({ title: "Settings", art: pageArtwork("deployment") }),
    Tabs({
      items: [
        {
          label: "Settings",
          content: [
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
                  width: "minmax(240px, 3fr)",
                },
                {
                  id: "value",
                  label: "Value",
                  mono: true,
                  width: "minmax(140px, 1fr)",
                },
                { id: "scopeLabel", label: "Kind", width: "130px" },
              ],
              paged: {
                search: "Search settings",
                pageSize: 25,
                filters: [
                  {
                    param: "scope",
                    label: "Every kind",
                    options: [
                      { label: "Global", value: "GLOBAL" },
                      { label: "This session", value: "LOCAL" },
                    ],
                  },
                ],
              },
              rowActions: [
                {
                  label: "Set",
                  icon: "edit",
                  dialog: {
                    title: "Set {name}",
                    content: Form({
                      schema: setSettingInput,
                      fields: [
                        TextInput({
                          name: "name",
                          value: { field: "name" },
                          hidden: true,
                        }),
                        TextInput({
                          name: "value",
                          label: "Value",
                          value: { field: "value" },
                        }),
                      ],
                      onSubmit: setSetting,
                      submitLabel: "Set",
                    }),
                  },
                },
                {
                  label: "Reset",
                  icon: "history",
                  action: resetSetting,
                  input: { name: "name" },
                  confirmation: {
                    title: "Reset {name}?",
                    description: "It goes back to DuckDB's default.",
                    confirmLabel: "Reset",
                  },
                },
              ],
            }),
          ],
        },
        {
          label: "Secrets",
          content: [
            Table({
              title: "Secrets",
              titleAction: Button({
                label: "New secret",
                icon: "plus",
                variant: "secondary",
                dialog: {
                  title: "New secret",
                  content: Form({
                    schema: createSecretInput,
                    fields: [
                      TextInput({ name: "name", label: "Name" }),
                      Select({
                        name: "type",
                        label: "Type",
                        value: "s3",
                        options: [
                          { label: "S3", value: "s3" },
                          { label: "Google Cloud Storage", value: "gcs" },
                          { label: "Cloudflare R2", value: "r2" },
                        ],
                      }),
                      TextInput({ name: "keyId", label: "Key ID" }),
                      TextInput({
                        name: "secret",
                        label: "Secret",
                        secret: true,
                      }),
                      TextInput({
                        name: "scope",
                        label: "Only for paths starting with (optional)",
                      }),
                    ],
                    onSubmit: createSecret,
                    submitLabel: "Create secret",
                  }),
                },
              }),
              source: secrets(),
              variant: "records",
              noun: "secret",
              columns: [
                {
                  id: "name",
                  label: "Name",
                  strong: true,
                  width: "minmax(220px, 1fr)",
                },
                { id: "type", label: "Type", width: "100px" },
                { id: "scope", label: "Used for", mono: true },
              ],
              rowActions: [
                {
                  label: "Drop",
                  icon: "trash",
                  variant: "danger",
                  action: dropSecret,
                  input: { name: "name" },
                  confirmation: {
                    title: "Drop {name}?",
                    description: "Statements that need it will fail.",
                    confirmLabel: "Drop secret",
                  },
                },
              ],
            }),
          ],
        },
      ],
    }),
  ],
});

export const extensionsPage = definePage({
  path: "/extensions",
  render: () => [
    PageHeader({ title: "Extensions", art: pageArtwork("artifacts") }),
    Table({
      source: extensions(),
      rowActions: [
        {
          label: "Load",
          action: loadExtension,
          input: { name: "name" },
          when: { field: "loaded", equals: false },
        },
        {
          label: "Install",
          action: installExtension,
          input: { name: "name" },
          when: { field: "installed", equals: false },
        },
      ],
    }),
  ],
});

export const secretsPage = definePage({
  path: "/secrets",
  render: () => [
    PageHeader({ title: "Secrets", art: pageArtwork("keys") }),
    Table({
      source: secrets(),
      rowActions: [
        {
          label: "Drop",
          variant: "danger",
          action: dropSecret,
          input: { name: "name" },
        },
      ],
    }),
    Form({
      schema: createSecretInput,
      fields: [
        TextInput({ name: "type", label: "Type" }),
        TextInput({ name: "keyId", label: "Key ID" }),
        TextInput({ name: "secret", label: "Secret", secret: true }),
      ],
      onSubmit: createSecret,
      submitLabel: "Create secret",
    }),
  ],
});

export const functionsPage = definePage({
  path: "/functions",
  render: () => [
    PageHeader({ title: "Functions", art: pageArtwork("query") }),
    Tabs({
      items: [
        { label: "Functions", content: Table({ source: functions({}) }) },
        { label: "Types", content: Table({ source: types() }) },
      ],
    }),
  ],
});
