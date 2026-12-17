import { Client, type ClientChannel, type ConnectConfig, utils } from "ssh2";
import { SshError } from "./errors.js";
import { algorithmOf, fingerprintOf, normalizePrivateKey } from "./keys.js";
import { connectThroughProxy } from "./proxy.js";

export interface SshTarget {
  host: string;
  port: number;
  username: string;
  privateKey: string;
  keyPassphrase?: string;
  hostFingerprint?: string;
  connectTimeoutMs: number;
}

export interface HostKey {
  observed: string;
  algorithm: string;
}

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
  truncated: boolean;
}

export interface ExecOptions {
  timeoutMs: number;
  maxBytes?: number;
}

const DEFAULT_MAX_BYTES = 1024 * 1024;
const KEEPALIVE_MS = 15_000;

/** A fixed preference keeps the server presenting the same key every time. */
const HOST_KEY_ALGORITHMS = [
  "ssh-ed25519",
  "ecdsa-sha2-nistp256",
  "ecdsa-sha2-nistp384",
  "ecdsa-sha2-nistp521",
  "rsa-sha2-512",
  "rsa-sha2-256",
] as const;

async function baseConfig(target: SshTarget): Promise<ConnectConfig> {
  const proxyUrl = process.env.DSUI_CONNECTOR_PROXY_URL;
  let sock: ConnectConfig["sock"];
  if (proxyUrl) {
    try {
      sock = await connectThroughProxy(
        proxyUrl,
        target.host,
        target.port,
        target.connectTimeoutMs,
      );
    } catch (error) {
      throw new SshError("SSH_UNREACHABLE", messageOf(error));
    }
  }
  return {
    host: target.host,
    port: target.port,
    username: target.username,
    readyTimeout: target.connectTimeoutMs,
    keepaliveInterval: KEEPALIVE_MS,
    keepaliveCountMax: 3,
    agentForward: false,
    algorithms: { serverHostKey: [...HOST_KEY_ALGORITHMS] },
    ...(sock ? { sock } : {}),
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "unknown error";
}

function connectFailure(
  error: Error & { level?: string },
  target: SshTarget,
): SshError {
  const where = `${target.username}@${target.host}:${target.port}`;
  if (error.level === "client-authentication")
    return new SshError(
      "SSH_AUTH_FAILED",
      `the server rejected the key for ${where}`,
    );
  return new SshError(
    "SSH_UNREACHABLE",
    `cannot connect to ${where} (${error.message})`,
  );
}

/** Reads the server's host key and hangs up before any authentication. */
export async function scanHostKey(target: SshTarget): Promise<HostKey> {
  const config = await baseConfig(target);
  const client = new Client();
  try {
    return await new Promise<HostKey>((resolve, reject) => {
      let seen = false;
      client.on("error", (error) => {
        if (!seen) reject(connectFailure(error, target));
      });
      client.on("close", () => {
        if (!seen)
          reject(
            new SshError("SSH_UNREACHABLE", "the server closed the connection"),
          );
      });
      client.connect({
        ...config,
        hostVerifier: (key: Buffer) => {
          seen = true;
          resolve({
            observed: fingerprintOf(key),
            algorithm: algorithmOf(key),
          });
          return false;
        },
      });
    });
  } finally {
    client.destroy();
    config.sock?.destroy();
  }
}

/** One authenticated connection to the registered host, opened on first use. */
export class SshConnection {
  private connecting: Promise<Client> | undefined;
  private client: Client | undefined;

  constructor(readonly target: SshTarget) {}

  private connect(): Promise<Client> {
    this.connecting ??= this.open().catch((error) => {
      this.connecting = undefined;
      throw error;
    });
    return this.connecting;
  }

  private async open(): Promise<Client> {
    const privateKey = normalizePrivateKey(this.target.privateKey);
    const parsed = utils.parseKey(privateKey, this.target.keyPassphrase);
    if (parsed instanceof Error)
      throw new SshError(
        "SSH_BAD_KEY",
        `the private key cannot be read (${parsed.message})`,
      );
    const expected = this.target.hostFingerprint;
    if (!expected) {
      const { observed } = await scanHostKey(this.target);
      throw new SshError(
        "SSH_HOST_KEY_UNCONFIRMED",
        `confirm the host key before connecting. Observed ${observed}`,
      );
    }
    const config = await baseConfig(this.target);
    const client = new Client();
    let mismatch: string | undefined;
    await new Promise<void>((resolve, reject) => {
      client.on("ready", () => resolve());
      client.on("error", (error) => {
        reject(
          mismatch
            ? new SshError(
                "SSH_HOST_KEY_CHANGED",
                `expected ${expected} got ${mismatch}. Confirm the new key before connecting`,
              )
            : connectFailure(error, this.target),
        );
      });
      client.on("close", () => {
        this.forget(client);
        reject(
          new SshError("SSH_UNREACHABLE", "the server closed the connection"),
        );
      });
      try {
        client.connect({
          ...config,
          privateKey,
          ...(this.target.keyPassphrase
            ? { passphrase: this.target.keyPassphrase }
            : {}),
          hostVerifier: (key: Buffer) => {
            const observed = fingerprintOf(key);
            if (observed === expected) return true;
            mismatch = observed;
            return false;
          },
        });
      } catch (error) {
        reject(new SshError("SSH_UNREACHABLE", messageOf(error)));
      }
    }).catch((error) => {
      client.destroy();
      config.sock?.destroy();
      throw error;
    });
    this.client = client;
    return client;
  }

  private forget(client: Client): void {
    if (this.client !== client) return;
    this.client = undefined;
    this.connecting = undefined;
  }

  /**
   * Runs a POSIX script. It travels over stdin, so neither the script nor the
   * data inside it shows up in the remote process list.
   */
  async run(script: string, options: ExecOptions): Promise<ExecResult> {
    const client = await this.connect();
    const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    return new Promise((resolve, reject) => {
      let channel: ClientChannel | undefined;
      let settled = false;
      let truncated = false;
      let code: number | undefined;
      const out = { chunks: [] as Buffer[], size: 0 };
      const err = { chunks: [] as Buffer[], size: 0 };

      const collect = (into: typeof out) => (chunk: Buffer) => {
        const room = maxBytes - into.size;
        if (chunk.length > room) truncated = true;
        if (room <= 0) return;
        const kept = chunk.subarray(0, room);
        into.chunks.push(kept);
        into.size += kept.length;
      };
      const settle = (error?: SshError) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        client.off("close", onLost);
        if (error) reject(error);
        else
          resolve({
            code: code as number,
            stdout: Buffer.concat(out.chunks).toString("utf8"),
            stderr: Buffer.concat(err.chunks).toString("utf8"),
            truncated,
          });
      };
      const lost = () =>
        new SshError(
          "SSH_CONNECTION_LOST",
          "the connection dropped before the result arrived. The remote state is unconfirmed",
        );
      const onLost = () => settle(lost());
      const timer = setTimeout(() => {
        settle(
          new SshError(
            "SSH_TIMEOUT",
            `no result within ${options.timeoutMs} ms. The remote state is unconfirmed`,
          ),
        );
        // A hung channel can take the connection with it; start clean next time.
        this.close();
      }, options.timeoutMs);
      client.once("close", onLost);

      try {
        client.exec("sh -s", (error, stream) => {
          if (error)
            return settle(new SshError("SSH_REMOTE_ERROR", error.message));
          channel = stream;
          if (settled) return channel.close();
          stream.on("data", collect(out));
          stream.stderr.on("data", collect(err));
          stream.on("exit", (status: number | null) => {
            if (typeof status === "number") code = status;
          });
          stream.on("close", () =>
            settle(code === undefined ? lost() : undefined),
          );
          // Parsed whole before it runs, so no command can consume the rest.
          stream.end(
            `dsui_main() {\nexport LC_ALL=C\n${script}\n}\ndsui_main </dev/null\nexit $?\n`,
          );
        });
      } catch (error) {
        settle(new SshError("SSH_CONNECTION_LOST", messageOf(error)));
      }
    });
  }

  close(): void {
    const client = this.client;
    this.client = undefined;
    this.connecting = undefined;
    client?.destroy();
  }
}
