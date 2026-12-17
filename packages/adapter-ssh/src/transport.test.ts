import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createServer, connect as netConnect, type Server } from "node:net";
import ssh2, { type Connection, type ServerChannel } from "ssh2";
import { SshConnection, type SshTarget, scanHostKey } from "./client.js";
import { fingerprintOf } from "./keys.js";

/**
 * A scripted SSH server, so the failures a healthy sshd will not produce on
 * demand can be tested on any machine.
 */
const hostKeys = ssh2.utils.generateKeyPairSync("ed25519");
const clientKeys = ssh2.utils.generateKeyPairSync("ed25519");
const otherKeys = ssh2.utils.generateKeyPairSync("ed25519");

const publicBlob = (key: string) => {
  const parsed = ssh2.utils.parseKey(key);
  if (parsed instanceof Error) throw parsed;
  return (Array.isArray(parsed) ? parsed[0] : parsed)?.getPublicSSH() as Buffer;
};
const fingerprint = fingerprintOf(publicBlob(hostKeys.public));

let behaviour: "echo" | "hang" | "drop" | "flood" = "echo";
let authentications = 0;
const connections = new Set<Connection>();

function respond(
  client: Connection,
  stream: ServerChannel,
  input: string,
): void {
  if (behaviour === "hang") return;
  if (behaviour === "drop") {
    client.end();
    return;
  }
  stream.write(behaviour === "flood" ? "x".repeat(4096) : input);
  stream.exit(0);
  stream.end();
}

const server = new ssh2.Server({ hostKeys: [hostKeys.private] }, (client) => {
  connections.add(client);
  // Hanging up on purpose makes the server side report an error.
  client.on("error", () => connections.delete(client));
  client.on("authentication", (context) => {
    authentications++;
    if (
      context.method === "publickey" &&
      context.key.data.equals(publicBlob(clientKeys.public))
    )
      context.accept();
    else context.reject(["publickey"]);
  });
  client.on("ready", () => {
    client.on("session", (acceptSession) => {
      acceptSession().on("exec", (accept) => {
        const stream = accept();
        let input = "";
        stream.on("data", (chunk: Buffer) => {
          input += chunk;
        });
        stream.on("end", () => respond(client, stream, input));
      });
    });
  });
});

let port = 0;
let proxy: Server;
let proxyPort = 0;
const tunneled: string[] = [];

beforeAll(async () => {
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  port = (server.address() as { port: number }).port;
  // Stands in for the DSUI agent's loopback proxy: resolves a private name.
  proxy = createServer((socket) => {
    socket.once("data", (head) => {
      const target = /^CONNECT (\S+)/.exec(head.toString())?.[1] ?? "";
      tunneled.push(target);
      if (!target.startsWith("private.internal:"))
        return void socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      const upstream = netConnect(port, "127.0.0.1", () => {
        socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        upstream.pipe(socket);
        socket.pipe(upstream);
      });
      upstream.on("error", () => socket.destroy());
      socket.on("error", () => upstream.destroy());
    });
  });
  await new Promise<void>((resolve) =>
    proxy.listen(0, "127.0.0.1", () => resolve()),
  );
  proxyPort = (proxy.address() as { port: number }).port;
});

afterAll(() => {
  for (const connection of connections) connection.end();
  server.close();
  proxy.close();
});

const target = (patch: Partial<SshTarget> = {}): SshTarget => ({
  host: "127.0.0.1",
  port,
  username: "tester",
  privateKey: clientKeys.private,
  hostFingerprint: fingerprint,
  connectTimeoutMs: 5_000,
  ...patch,
});

async function attempt(patch: Partial<SshTarget> = {}, timeoutMs = 2_000) {
  const connection = new SshConnection(target(patch));
  try {
    return await connection.run("echo hello", { timeoutMs, maxBytes: 1024 });
  } finally {
    connection.close();
  }
}

describe("host key", () => {
  test("is read without offering a credential", async () => {
    authentications = 0;
    expect(await scanHostKey(target())).toEqual({
      observed: fingerprint,
      algorithm: "ssh-ed25519",
    });
    expect(authentications).toBe(0);
  });

  test("blocks an unconfirmed host before authentication", async () => {
    authentications = 0;
    await expect(attempt({ hostFingerprint: undefined })).rejects.toThrow(
      `SSH_HOST_KEY_UNCONFIRMED: confirm the host key before connecting. Observed ${fingerprint}`,
    );
    expect(authentications).toBe(0);
  });

  test("blocks a changed key before authentication", async () => {
    authentications = 0;
    const expected = fingerprintOf(publicBlob(otherKeys.public));
    await expect(attempt({ hostFingerprint: expected })).rejects.toThrow(
      "SSH_HOST_KEY_CHANGED",
    );
    expect(authentications).toBe(0);
  });
});

describe("failures", () => {
  test("wrong key", async () => {
    await expect(attempt({ privateKey: otherKeys.private })).rejects.toThrow(
      "SSH_AUTH_FAILED",
    );
  });

  test("unreadable key", async () => {
    await expect(attempt({ privateKey: "nonsense" })).rejects.toThrow(
      "SSH_BAD_KEY",
    );
  });

  test("nothing listening", async () => {
    await expect(attempt({ port: 1 })).rejects.toThrow("SSH_UNREACHABLE");
  });

  test("timeout leaves the state unconfirmed", async () => {
    behaviour = "hang";
    await expect(attempt({}, 300)).rejects.toThrow("SSH_TIMEOUT");
    behaviour = "echo";
  });

  test("a dropped session is not reported as success", async () => {
    behaviour = "drop";
    await expect(attempt()).rejects.toThrow("SSH_CONNECTION_LOST");
    behaviour = "echo";
  });

  test("an oversized result is cut and marked", async () => {
    behaviour = "flood";
    const result = await attempt();
    expect(result.truncated).toBe(true);
    expect(result.stdout).toHaveLength(1024);
    behaviour = "echo";
  });

  test("reconnects after the connection was lost", async () => {
    const connection = new SshConnection(target());
    behaviour = "drop";
    await expect(connection.run("true", { timeoutMs: 2_000 })).rejects.toThrow(
      "SSH_CONNECTION_LOST",
    );
    behaviour = "echo";
    await Bun.sleep(100);
    expect((await connection.run("true", { timeoutMs: 2_000 })).code).toBe(0);
    connection.close();
  });
});

describe("DSUI agent routing", () => {
  test("tunnels through the connector proxy, which resolves the name", async () => {
    process.env.DSUI_CONNECTOR_PROXY_URL = `http://id:secret@127.0.0.1:${proxyPort}`;
    try {
      const result = await attempt({ host: "private.internal" });
      expect(result.stdout).toContain("echo hello");
      expect(tunneled).toContain(`private.internal:${port}`);
      await expect(attempt({ host: "other.internal" })).rejects.toThrow(
        "SSH_UNREACHABLE: Proxy refused",
      );
    } finally {
      delete process.env.DSUI_CONNECTOR_PROXY_URL;
    }
  });
});
