import { describe, expect, it } from "bun:test";
import { asSchema } from "ai";
import { toolInputSchemas } from "./tools";

/** Draft 2020-12, which Claude validates against, has no array form of `items`. */
function tupleAt(schema: unknown, path: string): string | undefined {
  if (!schema || typeof schema !== "object") return;
  for (const [key, value] of Object.entries(schema)) {
    if (key === "items" && Array.isArray(value)) return `${path}.items`;
    const found = tupleAt(value, `${path}.${key}`);
    if (found) return found;
  }
}

describe("tool input schemas", () => {
  for (const [name, schema] of Object.entries(toolInputSchemas))
    it(`${name} is one every provider accepts`, async () => {
      expect(tupleAt(await asSchema(schema).jsonSchema, name)).toBeUndefined();
    });
});
