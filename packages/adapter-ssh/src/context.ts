import { z } from "@northgraindata/dsui-adapter-sdk";
import { SshConnection } from "./client.js";
import { Operations } from "./operations.js";

const HOSTNAME = /^[A-Za-z0-9](?:[A-Za-z0-9_.-]*[A-Za-z0-9])?$|^[0-9a-fA-F:]+$/;

export const sshConnectionSchema = z.object({
  host: z
    .string()
    .trim()
    .max(253)
    .regex(HOSTNAME, "Enter a host name or IP address only")
    .describe("Host name or IP address of the server"),
  port: z.coerce.number().int().min(1).max(65_535).default(22),
  username: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_][A-Za-z0-9_.@$-]*$/, "Enter a valid account name"),
  privateKey: z
    .string()
    .min(1)
    .describe(
      "Private key in OpenSSH or PEM format. The agent gets the full rights of this account",
    ),
  keyPassphrase: z
    .string()
    .min(1)
    .optional()
    .describe("Only for an encrypted key"),
  // Named without "key" so the form does not mask a value people compare.
  hostFingerprint: z
    .string()
    .trim()
    .regex(/^SHA256:[A-Za-z0-9+/]{43}$/, "Expected SHA256:... as shown by DSUI")
    .optional()
    .describe(
      "Confirmed host key fingerprint. Leave empty to see the server's fingerprint first",
    ),
  connectTimeoutMs: z.coerce
    .number()
    .int()
    .min(1_000)
    .max(120_000)
    .default(15_000),
});

export type SshConfig = z.output<typeof sshConnectionSchema>;

export interface SshContext {
  config: SshConfig;
  connection: SshConnection;
  operations: Operations;
  dispose(): void;
}

/** Cheap and offline: the connection opens with the first request. */
export function createSshContext(config: SshConfig): SshContext {
  const connection = new SshConnection(config);
  const secrets = config.keyPassphrase ? [config.keyPassphrase] : [];
  return {
    config,
    connection,
    operations: new Operations(connection, secrets),
    dispose: () => connection.close(),
  };
}
