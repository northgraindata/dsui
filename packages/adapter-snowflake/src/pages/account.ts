import {
  Button,
  Chart,
  Columns,
  definePage,
  Form,
  KeyValue,
  PageHeader,
  pageArtwork,
  Section,
  Select,
  SummaryList,
  Table,
  Tabs,
  TextInput,
} from "@northgraindata/dsui-adapter-sdk";
import {
  autoSuspendInput,
  resizeWarehouse,
  resizeWarehouseInput,
  resumeComputePool,
  resumeWarehouse,
  setWarehouseAutoSuspend,
  suspendComputePool,
  suspendWarehouse,
} from "../actions.js";
import { WAREHOUSE_SIZES } from "../client.js";
import { homeSlowestQueries } from "../resources/home.js";
import {
  computePoolsList,
  parametersList,
  queriesPage,
  resourceMonitorsList,
  rolesList,
  usersPage,
  warehousesPage,
} from "../resources/lists.js";
import {
  creditsByDay,
  creditsByWarehouse,
  storageByDatabase,
  warehouseDetail,
  warehouseLoad,
} from "../resources.js";

const sizeOptions = WAREHOUSE_SIZES.map((s) => ({ label: s, value: s }));

export const computePage = definePage({
  path: "/compute",
  render: () => [
    PageHeader({ title: "Compute", art: pageArtwork("automation") }),
    Tabs({
      items: [
        {
          label: "Warehouses",
          content: Table({
            source: warehousesPage({}),
            variant: "records",
            noun: "warehouse",
            paged: {
              search: "Search warehouses",
              filters: [{ param: "size", label: "Any size", options: [] }],
            },
            rowStatus: { label: "state", tone: "stateTone" },
            columns: [
              {
                id: "name",
                label: "Warehouse",
                strong: true,
                detail: { field: "detail" },
                width: "minmax(200px, 1fr)",
              },
              { id: "state", label: "State", width: "100px" },
              { id: "running", label: "Running", width: "80px" },
              { id: "queued", label: "Queued", width: "80px" },
              { id: "autoSuspend", label: "Auto suspend", width: "110px" },
            ],
            rowLink: { path: "/compute/:name", params: { name: "name" } },
            rowActions: [
              {
                label: "Resume",
                icon: "play",
                action: resumeWarehouse,
                input: { warehouse: "name" },
                when: { field: "canResume", equals: true },
                confirmation: {
                  title: "Resume warehouse?",
                  description: "It starts using credits.",
                },
              },
              {
                label: "Suspend",
                icon: "pause",
                action: suspendWarehouse,
                input: { warehouse: "name" },
                when: { field: "canSuspend", equals: true },
                confirmation: {
                  title: "Suspend warehouse?",
                  description:
                    "Running statements finish; new ones resume it if auto resume is on.",
                },
              },
            ],
          }),
        },
        {
          label: "Compute pools",
          content: Table({
            source: computePoolsList(),
            variant: "records",
            rowStatus: { label: "stateLabel", tone: "stateTone" },
            columns: [
              {
                id: "name",
                label: "Compute pool",
                strong: true,
                detail: { field: "family" },
                width: "minmax(200px, 1fr)",
              },
              { id: "stateLabel", label: "State", width: "100px" },
              {
                id: "nodes",
                label: "Nodes",
                detail: { field: "limits" },
                width: "180px",
              },
              {
                id: "autoSuspendLabel",
                label: "Auto suspend",
                width: "110px",
              },
            ],
            rowActions: [
              {
                label: "Resume pool",
                icon: "play",
                action: resumeComputePool,
                input: { name: "name" },
                when: { field: "canResume", equals: true },
              },
              {
                label: "Suspend pool",
                icon: "pause",
                action: suspendComputePool,
                input: { name: "name" },
                when: { field: "canSuspend", equals: true },
              },
            ],
          }),
        },
      ],
    }),
  ],
});

export const warehouseDetailPage = definePage({
  path: "/compute/:name",
  render: ({ params }) => {
    const name = params.name ?? "";
    const detail = warehouseDetail({ warehouse: name });
    return [
      PageHeader({
        title: name,
        art: pageArtwork("automation"),
        variant: "detail",
        crumbs: [{ label: "Compute", link: "/compute" }],
        actions: [
          Button({
            label: "Resume",
            icon: "play",
            action: resumeWarehouse({ warehouse: name }),
          }),
          Button({
            label: "Suspend",
            icon: "pause",
            variant: "secondary",
            action: suspendWarehouse({ warehouse: name }),
          }),
        ],
      }),
      KeyValue({ title: "Details", source: detail }),
      Section({
        title: "Load, last 24 hours",
        content: Chart({
          source: warehouseLoad({ warehouse: name, metric: "running" }),
          kind: "area",
          label: "Running queries",
        }),
      }),
      Columns({
        columns: [
          {
            weight: 1,
            content: Section({
              title: "Resize warehouse",
              content: Form({
                schema: resizeWarehouseInput,
                fields: [
                  TextInput({
                    name: "warehouse",
                    label: "Warehouse",
                    value: name,
                  }),
                  Select({ name: "size", label: "Size", options: sizeOptions }),
                ],
                onSubmit: resizeWarehouse,
                submitLabel: "Resize",
              }),
            }),
          },
          {
            weight: 1,
            content: Section({
              title: "Auto suspend",
              content: Form({
                schema: autoSuspendInput,
                fields: [
                  TextInput({
                    name: "warehouse",
                    label: "Warehouse",
                    value: name,
                  }),
                  TextInput({
                    name: "seconds",
                    label: "Auto suspend after, seconds",
                  }),
                ],
                onSubmit: setWarehouseAutoSuspend,
                submitLabel: "Set auto suspend",
              }),
            }),
          },
        ],
      }),
      Section({
        title: "Latest queries",
        content: Table({
          source: queriesPage({ warehouse: name, limit: 10 }),
          variant: "records",
          rowStatus: { label: "status", tone: "statusTone" },
          columns: [
            {
              id: "startedAt",
              label: "Started",
              format: "datetime",
              width: "140px",
            },
            {
              id: "sql",
              label: "Query",
              mono: true,
              width: "minmax(220px, 1fr)",
            },
            { id: "user", label: "User", width: "130px" },
            { id: "duration", label: "Duration", width: "90px" },
          ],
        }),
      }),
    ];
  },
});

export const costPage = definePage({
  path: "/cost",
  render: () => [
    PageHeader({
      title: "Cost & usage",
      art: pageArtwork("partitions"),
    }),
    Section({
      title: "Compute credits, last 30 days · up to 3 hours behind",
      content: Chart({
        source: creditsByDay(),
        kind: "area",
        label: "Credits",
      }),
    }),
    Section({
      title: "Resource monitors",
      content: Table({
        source: resourceMonitorsList(),
        variant: "records",
        columns: [
          {
            id: "name",
            label: "Monitor",
            strong: true,
            detail: { field: "scope" },
            width: "minmax(180px, 1fr)",
          },
          {
            id: "usageLabel",
            label: "Used of quota",
            width: "minmax(200px, 1fr)",
          },
          { id: "triggers", label: "Then", width: "minmax(200px, 1fr)" },
        ],
      }),
    }),
    Columns({
      columns: [
        {
          weight: 1,
          content: Section({
            title: "Credits by warehouse, 30 days",
            content: Table({
              source: creditsByWarehouse(),
              columns: [
                { id: "warehouse", label: "Warehouse", strong: true },
                { id: "credits", label: "Credits" },
              ],
            }),
          }),
        },
        {
          weight: 1,
          content: Section({
            title: "Storage by database",
            content: Table({
              source: storageByDatabase(),
              columns: [
                { id: "database", label: "Database", strong: true },
                { id: "storageGb", label: "Active (GB)" },
                { id: "failsafeGb", label: "Fail-safe (GB)" },
              ],
            }),
          }),
        },
      ],
    }),
    SummaryList({
      title: "Slowest queries",
      link: { label: "All queries", path: "/queries" },
      source: homeSlowestQueries({}),
    }),
  ],
});

export const governancePage = definePage({
  path: "/governance",
  render: () => [
    PageHeader({ title: "Governance", art: pageArtwork("users") }),
    Tabs({
      items: [
        {
          label: "Users",
          content: Table({
            source: usersPage({}),
            variant: "records",
            noun: "user",
            paged: {
              search: "Search users",
              filters: [
                { param: "role", label: "Any role", options: [] },
                { param: "kind", label: "People and services", options: [] },
              ],
            },
            columns: [
              {
                id: "name",
                label: "User",
                strong: true,
                detail: { field: "kind" },
                width: "minmax(180px, 1fr)",
              },
              { id: "role", label: "Default role", width: "160px" },
              { id: "mfa", label: "MFA", width: "110px" },
              {
                id: "lastLogin",
                label: "Last sign-in",
                format: "datetime",
                width: "140px",
              },
              {
                id: "state",
                label: "State",
                format: "status",
                tone: "stateTone",
                width: "100px",
              },
            ],
          }),
        },
        {
          label: "Roles",
          content: Table({
            source: rolesList(),
            variant: "records",
            columns: [
              {
                id: "name",
                label: "Role",
                strong: true,
                detail: { field: "comment" },
                width: "minmax(180px, 1fr)",
              },
              {
                id: "assignedToUsers",
                label: "Assigned users",
                width: "140px",
              },
            ],
          }),
        },
      ],
    }),
  ],
});

export const settingsPage = definePage({
  path: "/settings",
  render: () => [
    PageHeader({ title: "Settings", art: pageArtwork("deployment") }),
    Table({
      source: parametersList(),
      variant: "records",
      columns: [
        {
          id: "key",
          label: "Parameter",
          mono: true,
          detail: { field: "description" },
          width: "minmax(260px, 1fr)",
        },
        { id: "value", label: "Value", mono: true, width: "160px" },
        { id: "defaultValue", label: "Default", mono: true, width: "140px" },
        { id: "level", label: "Level", width: "100px" },
      ],
    }),
  ],
});
