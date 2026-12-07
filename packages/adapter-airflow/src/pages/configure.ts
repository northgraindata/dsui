import {
  Button,
  CapacityCards,
  definePage,
  Form,
  PageHeader,
  Table,
  type TableRowAction,
  TextInput,
} from "@northgraindata/dsui-adapter-sdk";
import {
  createConnection,
  createConnectionInput,
  createPool,
  createPoolInput,
  createVariable,
  createVariableInput,
  deleteConnection,
  deletePool,
  deleteVariable,
  updateConnection,
  updatePool,
  updateVariable,
} from "../actions/admin.js";
import { art } from "../art.js";
import {
  CONNECTION_TYPES,
  connectionList,
  poolCards,
  variableList,
  variableValue,
} from "../resources/configure.js";

/** The fields Airflow itself stores for a connection. */
const connectionForm = (editing: boolean) =>
  Form({
    schema: createConnectionInput,
    fields: [
      ...(
        [
          {
            name: "connectionId",
            label: "Connection ID",
            width: "half",
            placeholder: "billing_db",
          },
          {
            name: "connectionType",
            label: "Type",
            width: "half",
            // The public API lists no types, so any can be typed.
            suggestions: CONNECTION_TYPES,
          },
          {
            name: "host",
            label: "Host",
            heading: "Server",
            width: "three-quarters",
            placeholder: "db.internal",
          },
          { name: "port", label: "Port", width: "quarter" },
          { name: "schema", label: "Schema" },
          {
            name: "login",
            label: "Login",
            heading: "Credentials",
            width: "half",
          },
        ] as const
      ).map((field) =>
        TextInput({
          ...field,
          ...(editing ? { value: { field: field.name } } : {}),
          // The ID names the record being saved.
          ...(editing && field.name === "connectionId"
            ? { readOnly: true }
            : {}),
        }),
      ),
      TextInput({
        name: "password",
        label: "Password",
        width: "half",
        secret: true,
        ...(editing ? { hint: "Empty keeps it" } : {}),
      }),
      TextInput({
        name: "description",
        label: "Description",
        fold: "Description and extra",
        ...(editing ? { value: { field: "description" } } : {}),
      }),
      TextInput({
        name: "extra",
        label: "Extra (JSON)",
        multiline: true,
        fold: "Description and extra",
        ...(editing ? { hint: "Empty keeps it" } : {}),
      }),
    ],
    onSubmit: editing ? updateConnection : createConnection,
    submitLabel: editing ? "Save" : "Create",
  });

const variableForm = (editing: boolean) =>
  Form({
    schema: createVariableInput,
    fields: [
      TextInput({
        name: "key",
        label: "Key",
        ...(editing ? { value: { field: "key" }, readOnly: true } : {}),
      }),
      TextInput({
        name: "value",
        label: editing ? "New value" : "Value",
        secret: true,
      }),
      TextInput({
        name: "description",
        label: "Description",
        ...(editing ? { value: { field: "description" } } : {}),
      }),
    ],
    onSubmit: editing ? updateVariable : createVariable,
    submitLabel: editing ? "Save" : "Create",
  });

const poolForm = (editing: boolean) =>
  Form({
    schema: createPoolInput,
    fields: [
      ...(
        [
          { name: "name", label: "Pool name" },
          { name: "slots", label: "Slots" },
          { name: "description", label: "Description" },
        ] as const
      ).map((field) =>
        TextInput({
          ...field,
          ...(editing ? { value: { field: field.name } } : {}),
          ...(editing && field.name === "name" ? { readOnly: true } : {}),
        }),
      ),
    ],
    onSubmit: editing ? updatePool : createPool,
    submitLabel: editing ? "Save" : "Create",
  });

const create = (
  label: string,
  description: string,
  content: ReturnType<typeof Form>,
) =>
  Button({
    label,
    icon: "plus",
    variant: "primary",
    dialog: { title: label, description, content },
  });

/** Edit in a modal, and delete after naming what goes. */
const remove = (
  action: NonNullable<TableRowAction["action"]>,
  input: Record<string, string>,
  title: string,
  description: string,
): TableRowAction => ({
  label: "Delete",
  icon: "trash",
  variant: "danger",
  action,
  input,
  confirmation: { title, description, confirmLabel: "Delete" },
});

export const connectionsPage = definePage({
  path: "/connections",
  render: () => [
    PageHeader({
      title: "Connections",
      art: art.connections,
      actions: create(
        "New connection",
        "DAGs read it by its ID.",
        connectionForm(false),
      ),
    }),
    Table({
      source: connectionList({}),
      variant: "records",
      noun: "connection",
      paged: {
        search: "Search ID, host or description",
        filters: [{ param: "type", label: "All types", options: [] }],
      },
      columns: [
        {
          id: "connectionId",
          label: "Connection",
          image: { field: "logo", fallback: "plug" },
          detail: { field: "description" },
          width: "minmax(220px, 1.1fr)",
        },
        { id: "typeName", label: "Type", width: "150px" },
        {
          id: "target",
          label: "Target",
          mono: true,
          width: "minmax(200px, 1fr)",
        },
        { id: "login", label: "Login", width: "100px" },
      ],
      rowMenu: true,
      rowActions: [
        {
          label: "Edit",
          icon: "edit",
          dialog: {
            title: "Edit {connectionId}",
            description: "DAGs read it by its ID.",
            content: connectionForm(true),
          },
        },
        remove(
          deleteConnection,
          { connectionId: "connectionId" },
          "Delete connection {connectionId}?",
          "DAGs using this connection may fail.",
        ),
      ],
    }),
  ],
});

export const variablesPage = definePage({
  path: "/variables",
  render: () => [
    PageHeader({
      title: "Variables",
      art: art.variables,
      actions: create(
        "New variable",
        "DAGs read it by its key.",
        variableForm(false),
      ),
    }),
    Table({
      source: variableList({}),
      variant: "records",
      noun: "variable",
      paged: { search: "Search key or description" },
      columns: [
        {
          id: "key",
          label: "Key",
          image: { field: "logo", fallback: "braces" },
          detail: { field: "description" },
          width: "minmax(220px, 0.8fr)",
        },
        {
          id: "value",
          label: "Value",
          format: "reveal",
          reveal: { resourceId: variableValue.id, input: { key: "key" } },
          width: "minmax(220px, 1fr)",
        },
      ],
      rowActions: [
        {
          label: "Edit",
          icon: "edit",
          dialog: {
            title: "Edit {key}",
            description: "Saving replaces the value.",
            content: variableForm(true),
          },
        },
        remove(
          deleteVariable,
          { key: "key" },
          "Delete variable {key}?",
          "DAGs that read it will fail.",
        ),
      ],
    }),
  ],
});

export const poolsPage = definePage({
  path: "/pools",
  render: () => [
    PageHeader({
      title: "Pools",
      art: art.pools,
      actions: create(
        "New pool",
        "A pool limits how many tasks run at once.",
        poolForm(false),
      ),
    }),
    CapacityCards({
      source: poolCards(),
      noun: "pool",
      actions: [
        {
          label: "Edit",
          icon: "edit",
          dialog: { title: "Edit pool {name}", content: poolForm(true) },
        },
        {
          ...remove(
            deletePool,
            { name: "name" },
            "Delete pool {name}?",
            "Tasks assigned to this pool may stop scheduling.",
          ),
          // Airflow does not allow its own pool to be deleted.
          when: { field: "name", notEquals: "default_pool" },
        },
      ],
    }),
  ],
});
