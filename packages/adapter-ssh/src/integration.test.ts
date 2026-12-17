import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  type ActionBinding,
  createAdapterInstance,
  type ResourceBinding,
} from "@northgraindata/dsui-adapter-sdk";
import { cancelOperation, runCommand, writeFile } from "./actions.js";
import adapter from "./adapter.js";
import { scanHostKey } from "./client.js";
import type { Operation, OperationSummary } from "./operations.js";
import type { LogResult, ResourceUsage, SystemInfo } from "./probes.js";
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

/**
 * Runs against a real, disposable Linux SSH server:
 *   test/start-server.sh debian key.pub
 *   DSUI_SSH_TEST_HOST=... DSUI_SSH_TEST_KEY=key bun test
 * The account `tester` must be unprivileged and `root` must accept the key.
 */
const host = process.env.DSUI_SSH_TEST_HOST;
const keyPath = process.env.DSUI_SSH_TEST_KEY;
const port = Number(process.env.DSUI_SSH_TEST_PORT ?? 22);

const run = `t${Date.now().toString(36)}`;

describe.skipIf(!host || !keyPath)("a real SSH server", () => {
  const opened: { dispose(): Promise<void> }[] = [];
  afterAll(async () => {
    await Promise.all(opened.map((instance) => instance.dispose()));
  });

  async function connect(username: string) {
    const config = {
      host: host as string,
      port,
      username,
      privateKey: readFileSync(keyPath as string, "utf8"),
      connectTimeoutMs: 10_000,
    };
    const { observed } = await scanHostKey(config);
    const instance = await createAdapterInstance(adapter, {
      ...config,
      hostFingerprint: observed,
    });
    opened.push(instance);
    const read = async <T>(binding: ResourceBinding<T, unknown, unknown>) => {
      const result = await instance.executeResource(binding);
      if (result.status === "error") throw result.error;
      return result.data as never;
    };
    const act = async (binding: ActionBinding<unknown, unknown, unknown>) => {
      const result = await instance.executeAction(binding);
      if (result.status === "error") throw result.error;
      return result.data as never;
    };
    const exec = (
      command: string,
      extra: Record<string, unknown> = {},
    ): Promise<Operation> => act(runCommand({ command, ...extra }) as never);
    return { instance, read, act, exec };
  }

  test("inventory works for a limited account and changes nothing", async () => {
    const root = await connect("root");
    const { read } = await connect("tester");
    await root.exec("touch /tmp/marker; sleep 1", { waitSeconds: 10 });
    const info: SystemInfo = await read(system() as never);
    expect(info.account).toMatchObject({
      user: "tester",
      privilege: "limited",
    });
    const usage: ResourceUsage = await read(resourceUsage() as never);
    expect(usage.cpu.cores).toBeGreaterThan(0);
    expect(usage.disks.some((disk) => disk.mount === "/")).toBe(true);
    expect(usage.disks[0]?.inodesTotal).toBeGreaterThan(0);
    for (const binding of [containers(), services(), hostKey(), operations()])
      expect(await read(binding as never)).toBeDefined();
    const journal: LogResult = await read(logs({ source: "journal" }) as never);
    expect(["ok", "not-installed", "permission-denied"]).toContain(
      journal.status,
    );
    const changed = await root.exec(
      // The server logs the login itself, so its log files are expected to move.
      "find /etc /home /usr /var /opt -xdev -path /var/log -prune -o -newer /tmp/marker -print 2>/dev/null | head",
      { waitSeconds: 30 },
    );
    expect(changed.output).toBe("");
  }, 60_000);

  test("records exit code and output, and redacts it", async () => {
    const { exec, read } = await connect("tester");
    const result = await exec(
      "echo out; echo err >&2; echo DB_PASSWORD=hunter2; exit 3",
    );
    expect(result).toMatchObject({ state: "failed", exitCode: 3 });
    expect(result.output).toContain("out\nerr\n");
    expect(result.output).not.toContain("hunter2");
    const again: Operation = await read(
      operation({ operationId: result.operationId }) as never,
    );
    expect(again).toEqual(result);
    const list: { operations: OperationSummary[] } = await read(
      operations() as never,
    );
    expect(list.operations.map((item) => item.operationId)).toContain(
      result.operationId,
    );
  }, 60_000);

  test("repeating an operation id does not run the command again", async () => {
    const { exec } = await connect("tester");
    const command = `echo x >> /tmp/${run}; wc -l < /tmp/${run}`;
    const operationId = `${run}-once`;
    const first = await exec(command, { operationId });
    const second = await exec(command, { operationId });
    expect(first.output.trim()).toBe("1");
    expect(second.output.trim()).toBe("1");
    await expect(exec("echo other", { operationId })).rejects.toThrow(
      "different command",
    );
  }, 60_000);

  test("a long command outlives the session that started it", async () => {
    const first = await connect("tester");
    const operationId = `${run}-long`;
    const started = await first.exec("sleep 4; echo finished", {
      operationId,
      waitSeconds: 0,
    });
    expect(started.state).toBe("running");
    await first.instance.dispose();
    const second = await connect("tester");
    await Bun.sleep(5_000);
    const done: Operation = await second.read(
      operation({ operationId }) as never,
    );
    expect(done).toMatchObject({ state: "succeeded", exitCode: 0 });
    expect(done.output.trim()).toBe("finished");
  }, 60_000);

  test("a time limit stops the command and its children", async () => {
    const { exec } = await connect("tester");
    const result = await exec("sleep 60 & sleep 61; wait", {
      timeoutSeconds: 2,
      waitSeconds: 20,
    });
    expect(result.state).toBe("timed_out");
    const left = await exec("pgrep -f 'sleep 6[01]' || echo none");
    expect(left.output.trim()).toBe("none");
  }, 60_000);

  test("cancel is reported only once the process is gone", async () => {
    const { exec, act } = await connect("tester");
    const started = await exec("trap '' TERM; sleep 70", { waitSeconds: 1 });
    const cancelled: Operation = await act(
      cancelOperation({ operationId: started.operationId }) as never,
    );
    expect(cancelled.state).toBe("cancelled");
    const left = await exec("pgrep -f 'sleep 70' || echo none");
    expect(left.output.trim()).toBe("none");
  }, 60_000);

  test("a killed wrapper reads as unknown, not as success", async () => {
    const { exec, read } = await connect("tester");
    const operationId = `${run}-lost`;
    await exec("sleep 80", { operationId, waitSeconds: 0 });
    await exec(
      // The whole wrapper group at once, as a reboot would.
      `kill -9 -$(cat ~/.dsui/operations/${operationId}/pid) -$(cat ~/.dsui/operations/${operationId}/child)`,
    );
    const lost: Operation = await read(operation({ operationId }) as never);
    expect(lost.state).toBe("unknown");
  }, 60_000);

  test("large output is bounded and keeps the end", async () => {
    const { exec } = await connect("tester");
    const result = await exec(
      'i=0; while [ $i -lt 20000 ]; do echo "line $i ................................"; i=$((i+1)); done; echo THE-END',
      { waitSeconds: 30 },
    );
    expect(result.truncated).toBe(true);
    expect(result.output.length).toBeLessThanOrEqual(48 * 1024);
    expect(result.outputTail).toContain("THE-END");
    const size = await exec(
      `wc -c < ~/.dsui/operations/${result.operationId}/output`,
    );
    expect(Number(size.output)).toBeLessThanOrEqual(512 * 1024);
  }, 60_000);

  test("writes a file atomically and keeps its mode", async () => {
    const { exec, act } = await connect("tester");
    const path = `/tmp/${run} 'quoted'.txt`;
    const content = `héllo $(id) \`x\`\n${"y".repeat(100_000)}`;
    const written: { bytes: number; sha256: string } = await act(
      writeFile({ path, content, mode: "600" }) as never,
    );
    expect(written.bytes).toBe(Buffer.byteLength(content));
    expect(written.sha256).toHaveLength(64);
    await act(writeFile({ path, content: "second" }) as never);
    const check = await exec(`cat "${path}"; stat -c ' %a' "${path}"`);
    expect(check.output).toBe("second 600\n");
    await expect(
      act(writeFile({ path: "/etc/dsui-test", content: "no" }) as never),
    ).rejects.toThrow("SSH_REMOTE_ERROR");
  }, 60_000);

  test("a full disk keeps the old file and refuses new operations", async () => {
    const root = await connect("root");
    await root.exec(
      "mkdir -p /dev/shm/full && echo original > /dev/shm/full/keep && chmod -R 777 /dev/shm/full; dd if=/dev/zero of=/dev/shm/filler bs=1M 2>/dev/null; true",
      { waitSeconds: 30 },
    );
    const { act, exec, read } = await connect("tester");
    try {
      await expect(
        act(
          writeFile({
            path: "/dev/shm/full/keep",
            content: "z".repeat(100_000),
          }) as never,
        ),
      ).rejects.toThrow("SSH_REMOTE_ERROR");
      expect((await exec("cat /dev/shm/full/keep")).output).toBe("original\n");
      expect((await exec("ls -A /dev/shm/full")).output).toBe("keep\n");
      const usage: ResourceUsage = await read(resourceUsage() as never);
      expect(usage.disks).toBeDefined();
    } finally {
      await root.exec("rm -rf /dev/shm/filler /dev/shm/full", {
        waitSeconds: 30,
      });
    }
  }, 90_000);
});
