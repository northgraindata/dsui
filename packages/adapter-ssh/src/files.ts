import type { SshConnection } from "./client.js";
import { pairs, remoteFailure, sections, toBase64 } from "./shell.js";

const WRITE_TIMEOUT_MS = 60_000;
const DEFAULT_MODE = "644";
const BASE64_LINE = 76;

export interface WriteFileInput {
  path: string;
  content: string;
  encoding: "utf8" | "base64";
  mode?: string;
}

export interface WrittenFile {
  path: string;
  bytes: number;
  sha256: string;
}

/**
 * Writes beside the target and renames over it, so readers see the old file or
 * the new one and a full disk leaves the old one in place.
 */
export function writeScript(input: WriteFileInput): {
  script: string;
  bytes: number;
} {
  if (!input.path.startsWith("/") || input.path.includes("\0"))
    throw new Error("The path must be absolute");
  if (input.mode !== undefined && !/^0?[0-7]{3}$/.test(input.mode))
    throw new Error("The mode must be three octal digits");
  const data = Buffer.from(input.content, input.encoding);
  const lines: string[] = [];
  const encoded = data.toString("base64");
  for (let at = 0; at < encoded.length; at += BASE64_LINE)
    lines.push(encoded.slice(at, at + BASE64_LINE));
  const mode = input.mode
    ? `mode=${input.mode}`
    : `mode=$(stat -c %a "$path" 2>/dev/null || echo ${DEFAULT_MODE})`;
  const script = `
path=$(printf '%s' '${toBase64(input.path)}' | base64 -d)
dir=$(dirname -- "$path")
[ -d "$dir" ] || { echo "the directory does not exist" >&2; return 1; }
[ ! -d "$path" ] || { echo "the path is a directory" >&2; return 1; }
tmp=$(mktemp "$dir/.dsui-XXXXXX") || return 1
trap 'rm -f "$tmp"' EXIT
base64 -d > "$tmp" <<'DSUI_CONTENT'
${lines.join("\n")}
DSUI_CONTENT
[ $? -eq 0 ] && [ "$(($(wc -c < "$tmp")))" -eq ${data.length} ] ||
  { echo "the file was not written completely; is the disk full?" >&2; return 74; }
${mode}
chmod "$mode" "$tmp" || return 1
[ ! -e "$path" ] || chown "$(stat -c %u:%g "$path")" "$tmp" 2>/dev/null || true
mv -f -- "$tmp" "$path" || return 1
echo @@file
echo "sha256=$(sha256sum < "$path" 2>/dev/null | cut -d' ' -f1)"
`;
  return { script, bytes: data.length };
}

export async function writeRemoteFile(
  connection: SshConnection,
  input: WriteFileInput,
): Promise<WrittenFile> {
  const { script, bytes } = writeScript(input);
  const result = await connection.run(script, { timeoutMs: WRITE_TIMEOUT_MS });
  if (result.code !== 0) throw remoteFailure(result.code, result.stderr);
  return {
    path: input.path,
    bytes,
    sha256: pairs(sections(result.stdout).get("file")).sha256 ?? "",
  };
}
