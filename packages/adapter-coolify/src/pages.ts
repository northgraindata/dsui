import {
  Card,
  Collection,
  definePage,
  Grid,
  PageHeader,
  Resource,
  Section,
  Tabs,
  Value,
} from "@northgraindata/dsui-adapter-sdk";
import {
  applications,
  databases,
  deployments,
  overview,
  servers,
  services,
} from "./resources.js";

function count(title: string, field: string) {
  return Card({
    variant: "metric",
    title,
    content: Value({ field, format: "number", fallback: "Unavailable" }),
  });
}

function list(
  source:
    | ReturnType<typeof overview>
    | ReturnType<typeof applications>
    | ReturnType<typeof services>
    | ReturnType<typeof databases>
    | ReturnType<typeof servers>
    | ReturnType<typeof deployments>,
  field: string,
  card: Parameters<typeof Card>[0],
) {
  return Resource({
    source,
    content: Collection({ field, content: Card(card) }),
  });
}

export const overviewPage = definePage({
  path: "/",
  render: () => [
    PageHeader({ title: "Coolify" }),
    Resource({
      source: overview(),
      content: [
        Card({
          title: "Coolify",
          description: "Version",
          content: Value({ field: "version", fallback: "Unavailable" }),
        }),
        Grid({
          minColumnWidth: "sm",
          content: [
            count("Applications", "applications"),
            count("Services", "services"),
            count("Databases", "databases"),
            count("Servers", "servers"),
          ],
        }),
      ],
    }),
    Tabs({
      items: [
        {
          label: "Applications",
          content: list(applications(), "applications", {
            title: { field: "name" },
            description: { field: "fqdn" },
            badge: { field: "status" },
            content: Value({ field: "git_repository" }),
          }),
        },
        {
          label: "Services",
          content: list(services(), "services", {
            title: { field: "name" },
            description: { field: "description" },
            badge: { field: "status" },
          }),
        },
        {
          label: "Databases",
          content: list(databases(), "databases", {
            title: { field: "name" },
            description: { field: "type" },
            badge: { field: "status" },
          }),
        },
        {
          label: "Servers",
          content: list(servers(), "servers", {
            title: { field: "name" },
            description: { field: "ip" },
            badge: { field: "state" },
          }),
        },
        {
          label: "Deployments",
          content: Section({
            title: "Running now",
            content: list(deployments(), "deployments", {
              title: { field: "application_name" },
              description: { field: "commit_message" },
              badge: { field: "status" },
            }),
          }),
        },
      ],
    }),
  ],
});
