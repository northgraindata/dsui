import {
  Card,
  CodeBlock,
  Collection,
  definePage,
  Grid,
  KeyValue,
  PageHeader,
  Resource,
  Section,
  Tabs,
  Value,
} from "@northgraindata/dsui-adapter-sdk";
import { OPERATION_ID } from "./operations.js";
import {
  containers,
  hostKey,
  logs,
  operation,
  operations,
  resourceUsage,
  services,
  system,
} from "./resources.js";

function metric(
  title: string,
  field: string,
  format: "number" | "bytes" = "number",
) {
  return Card({
    variant: "metric",
    title,
    content: Value({ field, format, fallback: "Unavailable" }),
  });
}

function usage() {
  return Resource({
    source: resourceUsage(),
    content: [
      Grid({
        minColumnWidth: "sm",
        content: [
          metric("CPU cores", "cpu.cores"),
          metric("Load · 1 min", "cpu.load1"),
          metric("Load · 5 min", "cpu.load5"),
          metric("Load · 15 min", "cpu.load15"),
          metric("Memory available", "memory.availableBytes", "bytes"),
          metric("Memory total", "memory.totalBytes", "bytes"),
          metric("Swap free", "memory.swapFreeBytes", "bytes"),
          metric("Swap total", "memory.swapTotalBytes", "bytes"),
        ],
      }),
      Section({
        title: "Storage",
        content: Collection({
          field: "disks",
          content: Card({
            title: { field: "mount" },
            description: { field: "filesystem" },
            content: Grid({
              minColumnWidth: "sm",
              content: [
                metric("Available", "availableBytes", "bytes"),
                metric("Total", "totalBytes", "bytes"),
                metric("Disk used (%)", "usedPercent"),
                metric("Inodes used (%)", "inodesUsedPercent"),
              ],
            }),
          }),
        }),
      }),
    ],
  });
}

function recent() {
  return Resource({
    source: operations(),
    content: Section({
      title: "Recent operations",
      description:
        "Commands run through DSUI, newest first. Check the server before retrying an operation with an unknown result.",
      content: [
        Value({ field: "operations.length", fallback: "Unavailable" }),
        Collection({
          field: "operations",
          content: Card({
            variant: "interactive",
            title: { field: "preview" },
            description: { field: "startedAt" },
            badge: { field: "state" },
            link: { path: "/?operation=:id", params: { id: "operationId" } },
          }),
        }),
      ],
    }),
  });
}

function inventory(kind: "containers" | "services") {
  const docker = kind === "containers";
  return Resource({
    source: docker ? containers() : services(),
    content: [
      Card({
        title: docker ? "Docker" : "systemd",
        badge: { field: "status" },
        description: { field: "detail" },
        content: Value({ field: `${kind}.length` }),
      }),
      Collection({
        field: kind,
        content: Card({
          title: { field: "name" },
          description: { field: docker ? "image" : "description" },
          badge: { field: docker ? "state" : "active" },
          content: Value({ field: docker ? "status" : "sub" }),
        }),
      }),
    ],
  });
}

export const overviewPage = definePage({
  path: "/",
  render: ({ query }) => {
    const id = query.get("operation");
    if (id && OPERATION_ID.test(id))
      return [
        PageHeader({
          title: "Operation details",
          description: id,
          crumbs: [{ label: "SSH server", link: "/" }],
        }),
        Resource({
          source: operation({ operationId: id }),
          content: [
            Card({
              title: { field: "preview" },
              badge: { field: "state" },
              description: { field: "startedAt" },
              content: Grid({
                minColumnWidth: "sm",
                content: [
                  Card({
                    title: "Exit code",
                    content: Value({
                      field: "exitCode",
                      fallback: "Not recorded",
                    }),
                  }),
                  metric("Timeout (seconds)", "timeoutSeconds"),
                  Card({
                    title: "Finished",
                    content: Value({
                      field: "finishedAt",
                      fallback: "Not recorded",
                    }),
                  }),
                  Card({
                    title: "Output truncated",
                    content: Value({ field: "truncated" }),
                  }),
                ],
              }),
            }),
            CodeBlock({
              label: "Command output",
              language: "text",
              value: { field: "output" },
            }),
            CodeBlock({
              label: "Final lines",
              language: "text",
              value: { field: "outputTail" },
            }),
          ],
        }),
      ];
    return [
      PageHeader({ title: "SSH server" }),
      Resource({
        source: hostKey(),
        content: Card({
          title: "Host key",
          badge: { field: "state" },
          description:
            "Verify the observed fingerprint through an independent console before saving it in the connection. Stop if the key changed unexpectedly.",
          content: CodeBlock({
            label: "Observed fingerprint",
            language: "text",
            value: { field: "observed" },
          }),
        }),
      }),
      Tabs({
        items: [
          {
            label: "Overview",
            content: [
              Resource({
                source: system(),
                content: [
                  Card({
                    title: { field: "hostname" },
                    description: { field: "os" },
                    badge: { field: "arch" },
                    content: Value({ field: "kernel" }),
                  }),
                  KeyValue({
                    title: "SSH account and permissions",
                    field: "account",
                  }),
                ],
              }),
              usage(),
              recent(),
            ],
          },
          { label: "Containers", content: inventory("containers") },
          { label: "Services", content: inventory("services") },
          {
            label: "Journal",
            content: Resource({
              source: logs({ source: "journal", lines: 100 }),
              content: [
                Card({
                  title: "System journal",
                  description: { field: "detail" },
                  badge: { field: "status" },
                }),
                CodeBlock({
                  label: "Last 100 lines",
                  language: "text",
                  value: { field: "text" },
                }),
              ],
            }),
          },
        ],
      }),
    ];
  },
});
