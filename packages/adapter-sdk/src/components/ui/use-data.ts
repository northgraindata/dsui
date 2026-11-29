import { useEffect, useState } from "react";
import type { DataSource } from "../../resource";
import type { ComponentProps } from "../runtime";

/** A resource, followed while it polls. */
export function useData<T>(
  client: ComponentProps["client"],
  source: DataSource | undefined,
) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    void version;
    if (!source) return;
    let active = true;
    const receive = (value: unknown) => {
      if (!active) return;
      setData(value as T);
      setError(undefined);
    };
    const fail = (cause: unknown) => {
      if (active)
        setError(cause instanceof Error ? cause.message : "Could not load");
    };
    if (source.refresh?.kind === "poll" && client.watchResource) {
      const stop = client.watchResource(source, receive, fail);
      return () => {
        active = false;
        stop();
      };
    }
    client.executeResource(source).then(receive, fail);
    return () => {
      active = false;
    };
  }, [client, source, version]);
  return { data, error, reload: () => setVersion((value) => value + 1) };
}
