import { Button } from "@northgraindata/dsui-ui";
import type { DataPreviewProps } from "../primitives/data-preview";
import { type ComponentProps, componentProps } from "../runtime";
import { DataTable } from "./data-table";
import { useData } from "./use-data";

export default function DataPreviewView({ client, node }: ComponentProps) {
  const props = componentProps<DataPreviewProps>(node);
  const rows = useData<Record<string, unknown>[]>(client, props?.rows);
  const columns = useData<{ name: string; type?: string }[]>(
    client,
    props?.columns,
  );
  if (!props) return null;
  const error = rows.error ?? columns.error;
  return (
    <section className="dsui-preview-panel">
      <header>
        <h2>First 100 rows</h2>
        <Button
          variant="secondary"
          size="small"
          onClick={() => client.navigate(props.sqlPath)}
        >
          Open in SQL
        </Button>
      </header>
      {error ? (
        <p role="alert">{error}</p>
      ) : rows.data && columns.data ? (
        <DataTable
          columns={columns.data}
          rows={rows.data}
          rowNumbers
          className="dsui-preview-grid"
        />
      ) : (
        <p aria-busy="true">Loading rows…</p>
      )}
    </section>
  );
}
