import { defineAdapter } from "@northgraindata/dsui-adapter-sdk";
import {
  cancelOperation,
  runCommand,
  runScript,
  writeFile,
} from "./actions.js";
import {
  createSshContext,
  type SshConfig,
  type SshContext,
  sshConnectionSchema,
} from "./context.js";
import { sshHealth } from "./health.js";
import { sshIconUrl } from "./logo.js";
import { overviewPage } from "./pages.js";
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

export default defineAdapter<SshContext, SshConfig>({
  metadata: {
    id: "ssh",
    name: "SSH server",
    version: "0.1.0",
    author: "DSUI",
    description:
      "Inspect a Linux server over SSH and run approved commands on it.",
    iconUrl: sshIconUrl,
  },
  connectionMethods: {
    ssh: {
      label: "SSH key",
      description:
        "Connect with a private key. The agent can do whatever this account can do, and Docker access means control of the whole server.",
      schema: sshConnectionSchema,
      contextIdleTimeoutMs: 120_000,
    },
  },
  context: createSshContext,
  disposeContext: (ctx) => ctx.dispose(),
  latencyBudgetMs: 3_000,
  health: sshHealth,
  resources: [
    hostKey,
    system,
    resourceUsage,
    containers,
    services,
    logs,
    operations,
    operation,
  ],
  actions: [runCommand, runScript, writeFile, cancelOperation],
  pages: [overviewPage],
});
