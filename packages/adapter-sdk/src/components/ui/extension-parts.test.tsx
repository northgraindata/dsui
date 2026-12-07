import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RecordRows } from "./extension-parts";

const columns = [
  { id: "name", header: "Name", width: "1fr", cell: (item: string) => item },
];

describe("RecordRows", () => {
  test("a row that opens is a named link", () => {
    const html = renderToStaticMarkup(
      <RecordRows
        items={["orders"]}
        columns={columns}
        keyOf={(item) => item}
        labelOf={(item) => `Open ${item}`}
        onOpen={() => undefined}
      />,
    );
    expect(html).toContain('role="link"');
    expect(html).toContain('aria-label="Open orders"');
  });

  test("a row that leads nowhere only shows", () => {
    const html = renderToStaticMarkup(
      <RecordRows
        items={["orders"]}
        columns={columns}
        keyOf={(item) => item}
      />,
    );
    expect(html).not.toContain('role="link"');
    expect(html).not.toContain("tabindex");
  });
});
