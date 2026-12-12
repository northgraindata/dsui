const MAX_LENGTH = 600;

/**
 * A failure in words the model and the person can act on. Credentials that
 * errors tend to carry, in URLs and headers, are cut out.
 */
export function failureMessage(
  cause: unknown,
  secrets: readonly string[] = [],
): string {
  let text = cause instanceof Error ? cause.message : String(cause);
  for (const secret of secrets)
    if (secret) text = text.split(secret).join("[REDACTED]");
  text = text
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1[REDACTED]@")
    .replace(/\b(Bearer|Basic)\s+[^\s"']+/gi, "$1 [REDACTED]")
    .replace(
      /\b(password|secret|token|api[_-]?key)(["']?\s*[=:]\s*["']?)[^\s"'&,;]+/gi,
      "$1$2[REDACTED]",
    )
    .trim();
  if (!text) return "The request failed without a message";
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}…` : text;
}

/** By name: each plugin bundles its own copy of the class. */
export const isRequestError = (
  error: unknown,
): error is Error & { status: number } =>
  error instanceof Error && error.name === "PluginRequestError";
