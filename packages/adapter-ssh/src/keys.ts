import { createHash } from "node:crypto";

const PEM =
  /^-----BEGIN ([A-Z0-9 ]*PRIVATE KEY)-----([\s\S]*?)-----END \1-----$/;
const LINE_LENGTH = 70;

/**
 * Repairs a key that lost its line breaks on the way in: a single-line form
 * input drops them, and environment variables often carry a literal `\n`.
 * Keys with headers (legacy encrypted PEM) are left as they are.
 */
export function normalizePrivateKey(input: string): string {
  const text = input.replaceAll("\\n", "\n").replaceAll("\r\n", "\n").trim();
  const match = PEM.exec(text);
  if (!match || match[2]?.includes(":")) return `${text}\n`;
  const label = match[1] as string;
  const body = (match[2] as string).replace(/\s+/g, "");
  const lines: string[] = [];
  for (let at = 0; at < body.length; at += LINE_LENGTH)
    lines.push(body.slice(at, at + LINE_LENGTH));
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----\n`;
}

/** The fingerprint `ssh-keygen -lf` prints for the same public key. */
export function fingerprintOf(publicKey: Buffer): string {
  const digest = createHash("sha256").update(publicKey).digest("base64");
  return `SHA256:${digest.replace(/=+$/, "")}`;
}

/** An SSH public key blob starts with its length-prefixed algorithm name. */
export function algorithmOf(publicKey: Buffer): string {
  if (publicKey.length < 4) return "unknown";
  const length = publicKey.readUInt32BE(0);
  return publicKey.subarray(4, 4 + length).toString("ascii");
}
