import type { AdapterNavigation } from "@northgraindata/dsui-adapter-sdk";
import { useEffect, useState } from "react";
import { executeResource } from "../../api";

const REFRESH_MS = 30_000;

/**
 * What needs attention on each page of an adapter's sidebar. A count that
 * cannot be read is left out: a wrong zero would say that all is well.
 */
export function usePageCounts(
  serviceId: string,
  navigation: AdapterNavigation | undefined,
) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    setCounts({});
    const counted = (navigation ?? [])
      .flatMap((group) => group.items)
      .flatMap((item) =>
        item.count ? [{ path: item.path, resource: item.count.resource }] : [],
      );
    if (!counted.length) return;
    let active = true;
    const read = async () => {
      if (document.hidden) return;
      const results = await Promise.allSettled(
        counted.map((item) => executeResource(serviceId, item.resource, {})),
      );
      if (!active) return;
      setCounts(
        Object.fromEntries(
          results.flatMap((result, at) =>
            result.status === "fulfilled" &&
            typeof result.value.data === "number"
              ? [[counted[at]?.path ?? "", result.value.data]]
              : [],
          ),
        ),
      );
    };
    void read();
    const timer = setInterval(() => void read(), REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [serviceId, navigation]);
  return counts;
}
