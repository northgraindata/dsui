const origin = "https://dsui.northgraindata.com";

/** Docs link to pages without a trailing slash, so that form is canonical. */
export function canonicalDocsUrl(pathname: string): string {
  return new URL(pathname.replace(/\/$/, ""), origin).href;
}
