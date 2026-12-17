import { describe, expect, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { createAdapterInstance } from "@northgraindata/dsui-adapter-sdk";
import adapter from "./adapter.js";
import { sshConnectionSchema } from "./context.js";
import { writeScript } from "./files.js";
import { normalizePrivateKey } from "./keys.js";
import { parseOperations, startScript } from "./operations.js";
import {
  logScript,
  parseContainers,
  parseLog,
  parseResources,
  parseServices,
  parseSystem,
  privilegeOf,
} from "./probes.js";
import { redact } from "./redact.js";

const pem = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "pkcs1", format: "pem" },
}).privateKey;

describe("private key repair", () => {
  test("restores a key pasted into a single-line input", () => {
    expect(normalizePrivateKey(pem.replaceAll("\n", ""))).toContain(
      "-----BEGIN RSA PRIVATE KEY-----\n",
    );
    const body = (value: string) => value.replace(/\s+/g, "");
    expect(body(normalizePrivateKey(pem.replaceAll("\n", "")))).toBe(body(pem));
    expect(body(normalizePrivateKey(pem.replaceAll("\n", "\\n")))).toBe(
      body(pem),
    );
  });
});

describe("connection schema", () => {
  const base = { host: "10.0.0.5", username: "deploy", privateKey: "key" };

  test("applies defaults", () => {
    expect(sshConnectionSchema.parse(base)).toMatchObject({
      port: 22,
      connectTimeoutMs: 15_000,
    });
  });

  test.each([
    { host: "root@10.0.0.5" },
    { host: "-oProxyCommand=x" },
    { host: "a b" },
    { username: "a;b" },
    { port: 70_000 },
    { hostFingerprint: "MD5:aa" },
  ])("rejects %o", (patch) => {
    expect(sshConnectionSchema.safeParse({ ...base, ...patch }).success).toBe(
      false,
    );
  });
});

describe("adapter contract", () => {
  test("no resource or action input can name another host", () => {
    const names = [...adapter.resources, ...adapter.actions].flatMap((member) =>
      Object.keys(
        (
          member as unknown as {
            definition: { inputSchema?: { shape?: object } };
          }
        ).definition.inputSchema?.shape ?? {},
      ),
    );
    for (const forbidden of ["host", "port", "username", "privateKey"])
      expect(names).not.toContain(forbidden);
  });

  test("every action needs approval", () => {
    for (const action of adapter.actions)
      expect((action as { safe?: boolean }).safe).toBeUndefined();
  });

  test("builds a context without touching the network", async () => {
    const instance = await createAdapterInstance(adapter, {
      host: "203.0.113.1",
      username: "deploy",
      privateKey: pem,
    });
    await instance.dispose();
  });
});

describe("redaction", () => {
  test.each([
    ["DB_PASSWORD=hunter2horse", "hunter2horse"],
    [`${"LONG_PREFIX_".repeat(10)}TOKEN=hunter2horse`, "hunter2horse"],
    ['{"api_key": "abc123def456"}', "abc123def456"],
    ["postgres://app:s3cretpw@db:5432/x", "s3cretpw"],
    ["Authorization: Bearer abcdefghijklmnopqrstu", "abcdefghijklmnop"],
    ["run --password s3cretpw now", "s3cretpw"],
    ["AKIAABCDEFGHIJKLMNOP", "AKIAABCDEFGHIJKLMNOP"],
    ["-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1\n", "b3BlbnNzaC1"],
  ])("hides %s", (input, secret) => {
    expect(redact(input)).not.toContain(secret);
  });

  test("stays fast on long unbroken output", () => {
    const started = performance.now();
    for (const unit of ["a.", "a-", "password", "eyJ-", "http://a"])
      redact(unit.repeat(Math.ceil(65_536 / unit.length)));
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  test("keeps ordinary output and drops terminal control codes", () => {
    expect(redact("\u001b[31mdisk full\u001b[0m\r\nok\u0007")).toBe(
      "disk full\nok",
    );
  });
});

describe("probe parsing", () => {
  test("states the real rights of the account", () => {
    expect(privilegeOf(0, []).privilege).toBe("root");
    expect(privilegeOf(1000, ["docker"]).privilege).toBe("root-equivalent");
    expect(privilegeOf(1000, ["sudo"]).privilege).toBe("sudo-group");
    expect(privilegeOf(1000, ["app"]).privilege).toBe("limited");
  });

  test("reads system facts", () => {
    expect(
      parseSystem(
        "@@system\nhostname=vps\nos=Debian\nkernel=Linux 6\narch=aarch64\nuptime=12.5\nuser=a\nuid=1000\ngroups=a docker\n",
      ),
    ).toMatchObject({ hostname: "vps", uptimeSeconds: 12 });
  });

  test("reads disks and inodes and skips virtual mounts", () => {
    const usage = parseResources(
      [
        "@@cpu",
        "cores=2",
        "load=0.10 0.20 0.30 1/80 1",
        "@@memory",
        "MemTotal:  1000 kB",
        "MemAvailable:  500 kB",
        "@@disk",
        "Filesystem 1024-blocks Used Available Capacity Mounted on",
        "/dev/vda1 100 100 0 100% /",
        "tmpfs 10 0 10 0% /dev/shm",
        "@@inodes",
        "/dev/vda1 50 25 25 50% /",
      ].join("\n"),
    );
    expect(usage.disks).toHaveLength(1);
    expect(usage.disks[0]).toMatchObject({
      usedPercent: 100,
      inodesUsedPercent: 50,
    });
    expect(usage.memory.availableBytes).toBe(512_000);
  });

  test("separates missing Docker from denied Docker", () => {
    expect(parseContainers("@@status\nnot-installed\n").status).toBe(
      "not-installed",
    );
    expect(
      parseContainers(
        "@@status\nfailed\n@@error\npermission denied while trying to connect\n",
      ).status,
    ).toBe("permission-denied");
    expect(
      parseContainers(
        "@@status\nok\n@@rows\nabc\tdb\tpostgres:18\trunning\tUp 2 days\t5432/tcp\n",
      ).containers,
    ).toEqual([
      {
        id: "abc",
        name: "db",
        image: "postgres:18",
        state: "running",
        status: "Up 2 days",
        ports: "5432/tcp",
      },
    ]);
  });

  test("reads services and reports a host without systemd", () => {
    expect(
      parseServices(
        "@@status\nok\n@@rows\nssh.service loaded active running OpenSSH server\n",
      ).services[0],
    ).toMatchObject({ name: "ssh.service", sub: "running" });
    expect(parseServices("@@status\nnot-installed\n").status).toBe(
      "not-installed",
    );
  });

  test("refuses log names that could reach the shell", () => {
    for (const name of ["a b", "-f", "x';rm -rf /;'", "$(id)"])
      expect(() =>
        logScript({ source: "container", name, lines: 10 }),
      ).toThrow();
    expect(() => logScript({ source: "service", lines: 10 })).toThrow();
  });

  test("redacts log text and classifies failures", () => {
    expect(parseLog("TOKEN=abcdef123\n@@rc=0\n").text).not.toContain("abcdef");
    expect(parseLog("@@rc=127\n").status).toBe("not-installed");
    expect(parseLog("permission denied\n@@rc=1\n").status).toBe(
      "permission-denied",
    );
  });
});

describe("remote scripts", () => {
  test("never embed the command or content as plain shell text", () => {
    const script = startScript({
      script: "echo $(reboot); '",
      interpreter: "sh",
      operationId: "operation-1",
      timeoutSeconds: 5,
      waitSeconds: 0,
    });
    expect(script).not.toContain("reboot");
    const file = writeScript({
      path: "/tmp/$(reboot)",
      content: "DSUI_CONTENT\nreboot",
      encoding: "utf8",
    });
    expect(file.script).not.toContain("reboot");
  });

  test("validate ids, paths and modes", () => {
    expect(() =>
      startScript({
        script: "true",
        interpreter: "sh",
        operationId: "../../etc",
        timeoutSeconds: 1,
        waitSeconds: 0,
      }),
    ).toThrow();
    expect(() =>
      writeScript({ path: "relative", content: "", encoding: "utf8" }),
    ).toThrow();
    expect(() =>
      writeScript({
        path: "/a",
        content: "",
        encoding: "utf8",
        mode: "4755",
      }),
    ).toThrow();
  });

  test("never call a vanished process a success", () => {
    const [lost] = parseOperations(
      "@@op abcdefgh\nstatus=\nrunning=no\nsize=0\n",
    );
    expect(lost?.state).toBe("unknown");
  });
});
