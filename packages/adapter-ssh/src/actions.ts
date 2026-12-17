import { defineAction, z } from "@northgraindata/dsui-adapter-sdk";
import type { SshContext } from "./context.js";
import { writeRemoteFile } from "./files.js";
import { MAX_TIMEOUT_SECONDS, OPERATION_ID } from "./operations.js";

// None of these is `safe`: a shell is privileged whatever the command looks
// like, so every call asks for approval.

/** Keeps a whole request within what the adapter host accepts. */
const MAX_TEXT = 150_000;

const execution = {
  operationId: z
    .string()
    .regex(OPERATION_ID)
    .optional()
    .describe(
      "Your own id for this step. Repeating it returns the same run instead of running twice",
    ),
  timeoutSeconds: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_TIMEOUT_SECONDS)
    .default(60),
  waitSeconds: z.coerce
    .number()
    .int()
    .min(0)
    .max(60)
    .default(20)
    .describe(
      "How long to wait for the result. A longer command keeps running and can be read later",
    ),
};

export const runCommand = defineAction({
  id: "run-command",
  description:
    "Run a shell command on the server with the SSH account's rights. Returns the operation; a state of running means read it again later.",
  input: z.object({
    command: z.string().min(1).max(MAX_TEXT),
    ...execution,
  }),
  run: ({ command, ...rest }, ctx: SshContext) =>
    ctx.operations.start({ script: command, interpreter: "sh", ...rest }),
});

export const runScript = defineAction({
  id: "run-script",
  description:
    "Run a multi-line sh or bash script on the server with the SSH account's rights.",
  input: z.object({
    script: z.string().min(1).max(MAX_TEXT),
    interpreter: z.enum(["sh", "bash"]).default("sh"),
    ...execution,
  }),
  run: (input, ctx: SshContext) => ctx.operations.start(input),
});

export const writeFile = defineAction({
  id: "write-file",
  description:
    "Create or replace a file on the server in one atomic step. The directory must exist.",
  input: z.object({
    path: z.string().startsWith("/").max(4096),
    content: z.string().max(MAX_TEXT),
    encoding: z.enum(["utf8", "base64"]).default("utf8"),
    mode: z
      .string()
      .regex(/^0?[0-7]{3}$/)
      .optional(),
  }),
  run: (input, ctx: SshContext) => writeRemoteFile(ctx.connection, input),
});

export const cancelOperation = defineAction({
  id: "cancel-operation",
  description:
    "Stop a running command. It reports cancelled only when the process is confirmed gone.",
  input: z.object({ operationId: z.string().regex(OPERATION_ID) }),
  run: ({ operationId }, ctx: SshContext) => ctx.operations.cancel(operationId),
});
