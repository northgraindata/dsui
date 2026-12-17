/**
 * Command output and logs are untrusted and often carry credentials. This runs
 * before anything leaves the adapter. It is pattern based, so it lowers the
 * risk of a leak and cannot rule one out.
 */
const REDACTED = "[redacted]";

const RULES: readonly [RegExp, string][] = [
  [
    /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g,
    REDACTED,
  ],
  // scheme://user:password@host
  [
    /\b([a-z][a-z0-9+.-]{0,30}:\/\/[^\s/:@'"]{0,256}):[^\s/@'"]{1,512}@/gi,
    `$1:${REDACTED}@`,
  ],
  [
    /\b(authorization\s{0,8}[:=]\s{0,8}(?:bearer|basic|token)\s{1,8})[^\s'"]+/gi,
    `$1${REDACTED}`,
  ],
  [/\b(bearer\s{1,8})[A-Za-z0-9._~+/-]{16,}=*/gi, `$1${REDACTED}`],
  // NAME=value and "name": "value" where the name says it is a secret. Anchored
  // on the keyword and bounded, so long output cannot make matching quadratic.
  [
    /((?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credential)[\w.-]{0,64}["']?\s{0,8}[:=]\s{0,8})("[^"\n]{0,4096}"|'[^'\n]{0,4096}'|[^\s,;&'"]+)/gi,
    `$1${REDACTED}`,
  ],
  [/(\s--?(?:password|token|secret|api-key)[ =])\S+/gi, `$1${REDACTED}`],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, REDACTED],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, REDACTED],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, REDACTED],
  [/\bsk-[A-Za-z0-9_-]{20,}\b/g, REDACTED],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g, REDACTED],
  [
    /\beyJ[A-Za-z0-9_-]{8,2048}\.[A-Za-z0-9_-]{8,8192}\.[A-Za-z0-9_-]{8,2048}\b/g,
    REDACTED,
  ],
];

// ANSI sequences and control characters other than tab and newline.
const CONTROL =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping them is the point
  /\u001b\[[0-?]*[ -/]*[@-~]|[\u0000-\u0008\u000b-\u001f\u007f]/g;

export function redact(text: string, secrets: readonly string[] = []): string {
  let result = text.replaceAll("\r\n", "\n").replace(CONTROL, "");
  for (const secret of secrets)
    if (secret.length >= 4) result = result.replaceAll(secret, REDACTED);
  for (const [pattern, replacement] of RULES)
    result = result.replace(pattern, replacement);
  return result;
}
