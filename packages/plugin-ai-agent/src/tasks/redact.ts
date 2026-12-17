/**
 * Removes what looks like a credential from text that leaves DSUI. It catches
 * known shapes only; a provider still must not put secrets in its messages.
 */
export function redactText(text: string, secrets: readonly string[] = []) {
  let safe = text
    .replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
      "[REDACTED]",
    )
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1[REDACTED]@")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [REDACTED]")
    .replace(
      /\b(password|passwd|secret|token|api[_-]?key)(\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi,
      "$1$2[REDACTED]",
    );
  for (const secret of secrets)
    if (secret) safe = safe.split(secret).join("[REDACTED]");
  return safe;
}
