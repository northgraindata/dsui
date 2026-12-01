import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AdapterHostClient } from "../src/adapters/host";

/** Answers each request with as many characters as its input asks for. */
const HOST = `
for await (const line of console) {
  const { id, params } = JSON.parse(line);
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result: "x".repeat(params.input.size) }) + "\\n");
}
`;

async function ask(size: number) {
  const root = await mkdtemp(join(tmpdir(), "dsui-host-"));
  const script = join(root, "host.mjs");
  await writeFile(script, HOST);
  const client = new AdapterHostClient({
    command: process.execPath,
    args: [script],
    timeoutMs: 20_000,
  });
  try {
    return (await client.request({
      method: "action",
      input: { size },
    })) as string;
  } finally {
    await client.close(true);
    await rm(root, { recursive: true, force: true });
  }
}

// A large manifest, a few thousand result rows or a downloaded file.
test("an adapter can answer with a large result", async () => {
  expect(await ask(24 * 1024 * 1024)).toHaveLength(24 * 1024 * 1024);
}, 30_000);

test("an answer without bound is still refused", async () => {
  await expect(ask(70 * 1024 * 1024)).rejects.toThrow("exceeds output limit");
}, 30_000);
