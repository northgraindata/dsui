import { z } from "@northgraindata/dsui-adapter-sdk";
import { KeewanoError } from "./errors.js";

/*
 * Keewano's own MCP server, for what its REST API lacks: the behaviour digest
 * and the engines' reference. Users never set it up; it takes the same token.
 */
const URL_ = "https://api.keewano.com/mcp";
const PROTOCOL = "2025-06-18";
const TIMEOUT_MS = 150_000;
const PENDING_WAIT_MS = 3_000;

/** The tools this adapter calls. All of them only read. */
export type KeewanoTool =
  | "get_tool_guide"
  | "get_behavior_digest"
  | "get_engagement_report"
  | "get_economy_report"
  | "get_progression_report"
  | "get_data_table"
  | "run_sql_query"
  | "run_script_query";

const reply = z.object({
  id: z.number().optional(),
  result: z.unknown().optional(),
  error: z.object({ message: z.string() }).optional(),
});

const toolResult = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  structuredContent: z
    .object({
      status: z.unknown().optional(),
      callAgainWith: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
  isError: z.boolean().optional(),
});

const toolList = z.object({
  tools: z.array(
    z.object({
      name: z.string(),
      description: z.string().default(""),
      inputSchema: z.object({
        properties: z.record(z.string(), z.unknown()).default({}),
        required: z.array(z.string()).default([]),
      }),
    }),
  ),
});

export interface McpOptions {
  token: string;
  projectId: string;
  request: (url: string, init: RequestInit) => Promise<Response>;
}

/** A reply arrives as JSON, or as one event of a stream. */
function messages(body: string): unknown[] {
  const text = body.trimStart();
  const lines = text.startsWith("{")
    ? [text]
    : text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5));
  try {
    return lines.map((line) => JSON.parse(line));
  } catch {
    throw new KeewanoError("Keewano answered in an unexpected format");
  }
}

/** Keewano says PENDING ahead of any project data, which may say anything. */
function isPending(result: z.output<typeof toolResult>, text: string) {
  const preamble = text.split("<untrusted-project-data")[0] ?? "";
  return (
    /\bPENDING\b/.test(preamble) ||
    String(result.structuredContent?.status).toUpperCase() === "PENDING"
  );
}

export function createKeewanoMcp({ token, projectId, request }: McpOptions) {
  let session: Promise<string | null> | undefined;
  let lastId = 0;

  async function post(
    message: Record<string, unknown>,
    sessionId: string | null,
  ): Promise<Response> {
    try {
      return await request(URL_, {
        method: "POST",
        headers: {
          "k-token": token,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...(sessionId ? { "mcp-session-id": sessionId } : {}),
        },
        body: JSON.stringify({ jsonrpc: "2.0", ...message }),
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new KeewanoError("Keewano could not be reached");
    }
  }

  async function answer(response: Response, id: number): Promise<unknown> {
    if (!response.ok)
      throw new KeewanoError(`Keewano MCP answered HTTP ${response.status}`);
    for (const message of messages(await response.text())) {
      const parsed = reply.safeParse(message);
      if (!parsed.success || parsed.data.id !== id) continue;
      if (parsed.data.error) throw new KeewanoError(parsed.data.error.message);
      return parsed.data.result;
    }
    throw new KeewanoError("Keewano answered in an unexpected format");
  }

  async function open(): Promise<string | null> {
    const id = ++lastId;
    const response = await post(
      {
        id,
        method: "initialize",
        params: {
          protocolVersion: PROTOCOL,
          capabilities: {},
          clientInfo: { name: "dsui", version: "0.1.0" },
        },
      },
      null,
    );
    const sessionId = response.headers.get("mcp-session-id");
    await answer(response, id);
    await post({ method: "notifications/initialized" }, sessionId);
    return sessionId;
  }

  async function send(method: string, params: unknown): Promise<unknown> {
    for (let attempt = 0; ; attempt++) {
      session ??= open();
      const current = session;
      try {
        const sessionId = await current;
        const id = ++lastId;
        const response = await post({ id, method, params }, sessionId);
        // 404 means the server forgot the session.
        if (response.status !== 404 || attempt > 0)
          return await answer(response, id);
      } catch (error) {
        if (session === current) session = undefined;
        throw error;
      }
      if (session === current) session = undefined;
    }
  }

  return {
    /** Calls a tool on this connection's project and returns what it said. */
    async tool(
      name: KeewanoTool,
      input: Record<string, unknown>,
    ): Promise<string> {
      const deadline = Date.now() + TIMEOUT_MS;
      let args = input;
      for (;;) {
        const result = toolResult.safeParse(
          await send("tools/call", {
            name,
            // The guide takes no project; every other tool gets this one only.
            arguments:
              name === "get_tool_guide" ? args : { ...args, projectId },
          }),
        );
        if (!result.success)
          throw new KeewanoError("Keewano answered in an unexpected format");
        const text = result.data.content
          .map((part) => part.text ?? "")
          .join("\n");
        if (result.data.isError) throw new KeewanoError(text);
        if (!isPending(result.data, text)) return text;
        if (Date.now() > deadline)
          throw new KeewanoError(
            "The query is still running after 150 seconds. Run it again to collect the result.",
          );
        args = result.data.structuredContent?.callAgainWith ?? args;
        await new Promise((resolve) => setTimeout(resolve, PENDING_WAIT_MS));
      }
    },

    /** A tool's own description and arguments, without the project. */
    async toolInfo(name: KeewanoTool) {
      const list = toolList.safeParse(await send("tools/list", {}));
      const found = list.data?.tools.find((tool) => tool.name === name);
      if (!found)
        throw new KeewanoError(`Keewano no longer offers the tool ${name}`);
      const { projectId: _, ...properties } = found.inputSchema.properties;
      return {
        description: found.description,
        arguments: {
          properties,
          required: found.inputSchema.required.filter(
            (key) => key !== "projectId",
          ),
        },
      };
    },
  };
}
