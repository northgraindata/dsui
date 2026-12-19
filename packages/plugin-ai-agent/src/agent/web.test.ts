import { describe, expect, test } from "bun:test";
import { checkedUrl, fetchPage, htmlToText, isPublicAddress } from "./web";

describe("isPublicAddress", () => {
  test("refuses private, loopback, link-local and metadata addresses", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.9",
      "172.31.255.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
    ])
      expect(isPublicAddress(address)).toBe(false);
  });
  test("accepts public addresses", () => {
    for (const address of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"])
      expect(isPublicAddress(address)).toBe(true);
  });
});

describe("checkedUrl", () => {
  test("accepts ordinary pages", () => {
    expect(checkedUrl("https://docs.example.com/api?x=1").hostname).toBe(
      "docs.example.com",
    );
  });
  test("refuses other schemes, credentials, odd ports and local names", () => {
    for (const value of [
      "file:///etc/passwd",
      "ftp://example.com/a",
      "https://user:pw@example.com/",
      "https://example.com:8443/",
      "http://localhost/",
      "http://db.internal/",
      "not a url",
    ])
      expect(() => checkedUrl(value)).toThrow();
  });
});

describe("htmlToText", () => {
  test("drops scripts and tags, keeps text and absolute links", () => {
    const { title, text } = htmlToText(
      '<html><head><title> Docs </title><style>a{}</style></head><body><script>alert(1)</script><h1>API</h1><p>Use <a href="https://x.io/a">the guide</a> &amp; more</p></body></html>',
    );
    expect(title).toBe("Docs");
    expect(text).toContain("API");
    expect(text).toContain("the guide (https://x.io/a) & more");
    expect(text).not.toContain("alert");
  });
});

describe("fetchPage", () => {
  const html = (body: string, status = 200, headers = {}) =>
    new Response(body, {
      status,
      headers: { "content-type": "text/html", ...headers },
    });

  test("refuses a literal private address without fetching", async () => {
    let called = false;
    const fetcher = (async () => {
      called = true;
      return html("x");
    }) as unknown as typeof fetch;
    await expect(
      fetchPage("http://169.254.169.254/latest", 0, undefined, fetcher),
    ).rejects.toThrow();
    expect(called).toBe(false);
  });

  test("checks the address a redirect leads to", async () => {
    const fetcher = (async () =>
      html("", 302, {
        location: "http://10.0.0.5/admin",
      })) as unknown as typeof fetch;
    await expect(
      fetchPage("http://8.8.8.8/start", 0, undefined, fetcher),
    ).rejects.toThrow();
  });

  test("reads a page as text and pages on", async () => {
    const fetcher = (async () =>
      html(`<p>${"a".repeat(13_000)}</p>`)) as unknown as typeof fetch;
    const page = await fetchPage("http://8.8.8.8/doc", 0, undefined, fetcher);
    expect(page.text.length).toBe(12_000);
    expect(page.next).toBe(12_000);
    const rest = await fetchPage(
      "http://8.8.8.8/doc",
      12_000,
      undefined,
      fetcher,
    );
    expect(rest.next).toBeUndefined();
  });

  test("refuses a binary page", async () => {
    const fetcher = (async () =>
      html("x", 200, {
        "content-type": "application/octet-stream",
      })) as unknown as typeof fetch;
    await expect(
      fetchPage("http://8.8.8.8/file", 0, undefined, fetcher),
    ).rejects.toThrow();
  });
});
