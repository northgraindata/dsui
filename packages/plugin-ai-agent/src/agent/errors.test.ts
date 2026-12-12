import { describe, expect, it } from "bun:test";
import { PluginRequestError } from "@northgraindata/dsui-plugin-sdk";
import { failureMessage, isRequestError } from "./errors";

describe("failures", () => {
  it("keeps the reason and cuts out credentials", () => {
    const message = failureMessage(
      new Error(
        "connect postgres://admin:hunter2@db:5432 failed, password=hunter2 Bearer abc.def sk-model",
      ),
      ["sk-model"],
    );
    expect(message).toContain("failed");
    expect(message).toContain("db:5432");
    expect(message).not.toContain("hunter2");
    expect(message).not.toContain("abc.def");
    expect(message).not.toContain("sk-model");
  });

  it("recognises a request error from another copy of the SDK", () => {
    const copy = Object.assign(new Error("no"), { name: "PluginRequestError" });
    expect(isRequestError(copy)).toBe(true);
    expect(isRequestError(new PluginRequestError("no"))).toBe(true);
    expect(isRequestError(new Error("no"))).toBe(false);
  });
});
