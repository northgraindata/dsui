import { createHash, randomUUID } from "node:crypto";
import type { SshConnection } from "./client.js";
import { SshError } from "./errors.js";
import { redact } from "./redact.js";
import { fromBase64, remoteFailure, sections, toBase64 } from "./shell.js";

/**
 * Every command runs detached on the server and records its own result under
 * `~/.dsui/operations/<id>`, so a dropped connection, a DSUI restart or a
 * retried request can all find out what really happened.
 */
export const OPERATION_ID = /^[A-Za-z0-9_-]{8,64}$/;
export const MAX_TIMEOUT_SECONDS = 86_400;
const HEAD_BYTES = 512 * 1024;
const TAIL_BYTES = 64 * 1024;
const RETURNED_HEAD = 48 * 1024;
const RETURNED_TAIL = 16 * 1024;
const PREVIEW_LENGTH = 200;
const RETENTION_DAYS = 30;
const LIST_LIMIT = 50;
const REQUEST_MARGIN_MS = 30_000;

export type OperationState =
  | "running"
  | "succeeded"
  | "failed"
  | "timed_out"
  | "cancelled"
  | "unknown";

export interface OperationSummary {
  operationId: string;
  state: OperationState;
  preview: string;
  startedAt: string | null;
  finishedAt: string | null;
  exitCode: number | null;
}

export interface Operation extends OperationSummary {
  timeoutSeconds: number | null;
  output: string;
  outputTail: string;
  truncated: boolean;
}

export interface StartInput {
  script: string;
  interpreter: "sh" | "bash";
  operationId?: string;
  timeoutSeconds: number;
  waitSeconds: number;
}

/**
 * Runs on the server. The command gets its own session so a timeout or a
 * cancel can signal everything it started. Output keeps the first and last
 * part only, so a chatty command cannot fill the disk.
 */
const WRAPPER = `#!/bin/sh
dir=$1
limit=$2
interpreter=$3
trap '' HUP PIPE
cd "\${HOME:-/}" || exit 1
echo $$ > "$dir/pid"
{
  setsid "$interpreter" "$dir/script" </dev/null 2>&1 &
  child=$!
  echo "$child" > "$dir/child"
  (
    elapsed=0
    while [ "$elapsed" -lt "$limit" ]; do
      kill -0 "$child" 2>/dev/null || exit 0
      sleep 1
      elapsed=$((elapsed + 1))
    done
    : > "$dir/timedout"
    kill -TERM -"$child" 2>/dev/null
    sleep 5
    kill -KILL -"$child" 2>/dev/null
  ) >/dev/null 2>&1 &
  wait "$child"
  code=$?
  echo "$code $(date +%s)" > "$dir/status.tmp" && mv "$dir/status.tmp" "$dir/status"
  rm -f "$dir/script"
} | { head -c ${HEAD_BYTES} > "$dir/output"; tail -c ${TAIL_BYTES} > "$dir/tail"; }
`;

/** Shared by every script below: describes one operation directory. */
const DESCRIBE = `
root="\${HOME:?}/.dsui/operations"
alive() {
  pid=$(cat "$1/pid" 2>/dev/null) || return 1
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null || return 1
  # A reused pid must not pass for the wrapper.
  [ ! -r "/proc/$pid/cmdline" ] || tr '\\0' ' ' < "/proc/$pid/cmdline" | grep -qF -- "$1"
}
describe() {
  d=$1
  running=no
  alive "$d" && running=yes
  echo "@@op $(basename "$d")"
  echo "status=$(cat "$d/status" 2>/dev/null)"
  echo "running=$running"
  [ -e "$d/timedout" ] && echo timedout=yes
  [ -e "$d/cancelled" ] && echo cancelled=yes
  echo "started=$(cat "$d/started" 2>/dev/null)"
  echo "timeout=$(cat "$d/timeout" 2>/dev/null)"
  echo "preview=$(cat "$d/preview" 2>/dev/null)"
}
describe_output() {
  d=$1
  size=$(cat "$d/output" 2>/dev/null | wc -c)
  echo "size=$((size))"
  echo "head=$(head -c ${RETURNED_HEAD} "$d/output" 2>/dev/null | base64 | tr -d '\\n')"
  if [ "$size" -gt ${RETURNED_HEAD} ]; then
    source="$d/tail"
    [ -s "$source" ] || source="$d/output"
    echo "tail=$(tail -c ${RETURNED_TAIL} "$source" 2>/dev/null | base64 | tr -d '\\n')"
  fi
}
`;

/** Base64 has no shell metacharacters, so it can be embedded as it is. */
const writeBase64 = (content: string, file: string) =>
  `printf '%s' '${toBase64(content)}' | base64 -d > "${file}"`;

export function operationHash(input: {
  script: string;
  interpreter: string;
}): string {
  return createHash("sha256")
    .update(JSON.stringify([input.interpreter, input.script]))
    .digest("hex");
}

export function startScript(
  input: StartInput & { operationId: string },
): string {
  const { operationId: id, interpreter } = input;
  if (!OPERATION_ID.test(id)) throw new Error("Invalid operation id");
  const timeout = Math.trunc(input.timeoutSeconds);
  const wait = Math.trunc(input.waitSeconds);
  const preview = redact(input.script).replace(/\s+/g, " ").trim();
  const hash = operationHash(input);
  return `
${DESCRIBE}
for tool in setsid base64 ${interpreter}; do
  command -v "$tool" >/dev/null 2>&1 || { echo "the server is missing $tool" >&2; return 69; }
done
umask 077
mkdir -p "$root" || return 1
for old in "$root"/*/status; do
  [ -f "$old" ] && [ -n "$(find "$old" -mtime +${RETENTION_DAYS} 2>/dev/null)" ] && rm -rf "\${old%/status}"
done
dir="$root/${id}"
if mkdir "$dir" 2>/dev/null; then
  {
    ${writeBase64(input.script, "$dir/script")} &&
    ${writeBase64(WRAPPER, "$dir/wrapper")} &&
    printf '%s' '${toBase64(preview.slice(0, PREVIEW_LENGTH))}' > "$dir/preview" &&
    date +%s > "$dir/started" &&
    echo ${timeout} > "$dir/timeout" &&
    echo ${hash} > "$dir/hash"
  } || { rm -rf "$dir"; echo "cannot record the operation; is the disk full?" >&2; return 74; }
  if [ "$(id -u)" = 0 ] && [ -d /run/systemd/system ] && command -v systemd-run >/dev/null 2>&1; then
    # Survives logind ending the SSH session's processes.
    systemd-run --quiet --collect --unit="dsui-op-${id}" --setenv=HOME="$HOME" /bin/sh "$dir/wrapper" "$dir" ${timeout} ${interpreter} >/dev/null 2>&1 ||
      { rm -rf "$dir"; echo "systemd could not start the operation" >&2; return 70; }
  else
    nohup setsid /bin/sh "$dir/wrapper" "$dir" ${timeout} ${interpreter} </dev/null >/dev/null 2>&1 &
  fi
  tries=0
  while [ ! -s "$dir/pid" ] && [ "$tries" -lt 50 ]; do
    sleep 0.1 2>/dev/null || sleep 1
    tries=$((tries + 1))
  done
elif [ "$(cat "$dir/hash" 2>/dev/null)" != ${hash} ]; then
  echo "operation ${id} already exists with a different command" >&2
  return 65
fi
ticks=0
while [ ! -f "$dir/status" ] && [ "$ticks" -lt ${wait * 5} ] && alive "$dir"; do
  sleep 0.2 2>/dev/null || { sleep 1; ticks=$((ticks + 4)); }
  ticks=$((ticks + 1))
done
# Let the output pipe drain before reading it.
[ -f "$dir/status" ] && { sleep 0.2 2>/dev/null || sleep 1; }
describe "$dir"
describe_output "$dir"
`;
}

export function readScript(id: string): string {
  if (!OPERATION_ID.test(id)) throw new Error("Invalid operation id");
  return `
${DESCRIBE}
dir="$root/${id}"
[ -d "$dir" ] || return 0
describe "$dir"
describe_output "$dir"
`;
}

export function cancelScript(id: string): string {
  if (!OPERATION_ID.test(id)) throw new Error("Invalid operation id");
  return `
${DESCRIBE}
dir="$root/${id}"
[ -d "$dir" ] || return 0
if [ ! -f "$dir/status" ] && alive "$dir" && [ -s "$dir/child" ]; then
  child=$(cat "$dir/child")
  : > "$dir/cancelled"
  kill -TERM -"$child" 2>/dev/null
  waited=0
  while [ ! -f "$dir/status" ] && [ "$waited" -lt 5 ]; do sleep 1; waited=$((waited + 1)); done
  [ -f "$dir/status" ] || kill -KILL -"$child" 2>/dev/null
  while [ ! -f "$dir/status" ] && [ "$waited" -lt 10 ]; do sleep 1; waited=$((waited + 1)); done
fi
describe "$dir"
describe_output "$dir"
`;
}

export const LIST_SCRIPT = `
${DESCRIBE}
for name in $(ls -t "$root" 2>/dev/null | head -n ${LIST_LIMIT}); do
  [ -d "$root/$name" ] && describe "$root/$name"
done
true
`;

const isoFromEpoch = (seconds: string | undefined): string | null => {
  const value = Number(seconds);
  return value > 0 ? new Date(value * 1000).toISOString() : null;
};

function stateOf(
  values: Record<string, string>,
  exitCode: number | null,
): OperationState {
  if (exitCode !== null) {
    if (exitCode === 0) return "succeeded";
    if (values.cancelled) return "cancelled";
    return values.timedout ? "timed_out" : "failed";
  }
  return values.running === "yes" ? "running" : "unknown";
}

export function parseOperations(
  output: string,
  secrets: readonly string[] = [],
): Operation[] {
  return [...sections(output)].flatMap(([name, lines]) => {
    if (!name.startsWith("op ")) return [];
    const values: Record<string, string> = {};
    for (const line of lines) {
      const at = line.indexOf("=");
      if (at > 0) values[line.slice(0, at)] = line.slice(at + 1);
    }
    const [code, finished] = (values.status ?? "").split(" ");
    const exitCode = code ? Number(code) : null;
    const decode = (value: string | undefined) =>
      value ? redact(fromBase64(value), secrets) : "";
    const timeout = Number(values.timeout);
    return [
      {
        operationId: name.slice(3),
        state: stateOf(values, exitCode),
        preview: decode(values.preview),
        startedAt: isoFromEpoch(values.started),
        finishedAt: isoFromEpoch(finished),
        exitCode,
        timeoutSeconds: timeout > 0 ? timeout : null,
        output: decode(values.head),
        outputTail: decode(values.tail),
        truncated: Number(values.size) > RETURNED_HEAD,
      },
    ];
  });
}

export class Operations {
  constructor(
    private readonly connection: SshConnection,
    private readonly secrets: readonly string[] = [],
  ) {}

  private async query(script: string, timeoutMs = REQUEST_MARGIN_MS) {
    const result = await this.connection.run(script, { timeoutMs });
    if (result.code !== 0) throw remoteFailure(result.code, result.stderr);
    return parseOperations(result.stdout, this.secrets);
  }

  private only(operations: Operation[], id: string): Operation {
    const operation = operations[0];
    if (!operation)
      throw new SshError("SSH_REMOTE_ERROR", `operation ${id} does not exist`);
    return operation;
  }

  async start(input: StartInput): Promise<Operation> {
    const operationId = input.operationId ?? randomUUID();
    try {
      const operations = await this.query(
        startScript({ ...input, operationId }),
        input.waitSeconds * 1000 + REQUEST_MARGIN_MS,
      );
      return this.only(operations, operationId);
    } catch (error) {
      // Name the operation so the caller can check it instead of running again.
      if (
        error instanceof SshError &&
        (error.code === "SSH_TIMEOUT" || error.code === "SSH_CONNECTION_LOST")
      )
        throw new SshError(
          error.code,
          `${error.message.slice(error.code.length + 2)}. Check operation ${operationId} before running the command again`,
        );
      throw error;
    }
  }

  async read(id: string): Promise<Operation> {
    return this.only(await this.query(readScript(id)), id);
  }

  async cancel(id: string): Promise<Operation> {
    return this.only(await this.query(cancelScript(id)), id);
  }

  async list(): Promise<OperationSummary[]> {
    const operations = await this.query(LIST_SCRIPT);
    return operations.map(
      ({ output, outputTail, truncated, timeoutSeconds, ...summary }) =>
        summary,
    );
  }
}
