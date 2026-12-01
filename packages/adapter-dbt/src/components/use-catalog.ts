import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { useData } from "@northgraindata/dsui-adapter-sdk/components/ui/use-data";
import { useMemo } from "react";
import type { CatalogView } from "../views/catalog";
import { indexOf } from "./catalog-shared";

const source = {
  kind: "resource-binding" as const,
  resourceId: "catalog-view",
  input: undefined,
  refresh: { kind: "poll" as const, intervalMs: 30_000 },
};

export function useCatalog(client: ComponentProps["client"]) {
  const { data, error, reload } = useData<CatalogView[]>(client, source);
  const index = useMemo(
    () => (data?.[0] ? indexOf(data[0]) : undefined),
    [data],
  );
  return { index, error, reload };
}
