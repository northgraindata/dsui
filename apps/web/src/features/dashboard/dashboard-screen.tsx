import { useCallback, useEffect, useRef, useState } from "react";
import { getServices, type Service } from "../../api";
import { HomeDashboard } from "../../components/home-dashboard";
import { SERVICE_CONNECTIONS_CHANGED } from "../../service-events";
import { readRecentAdapterPage } from "../adapter-workspace/recent-adapter-page";
import { useAdapterCatalog } from "../adapters/use-adapter-catalog";

/** A faster answer would flash past, as if the press had done nothing. */
const SHORTEST_REFRESH_MS = 500;

export function DashboardScreen() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  // Whether an answer has ever arrived; checking again is not a first load.
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string>();
  const [recentPage] = useState(readRecentAdapterPage);
  const catalog = useAdapterCatalog();
  const latest = useRef(0);

  const load = useCallback(async (measure: boolean) => {
    const mine = ++latest.current;
    setLoading(true);
    setError(undefined);
    const shown = new Promise((done) =>
      setTimeout(done, measure ? SHORTEST_REFRESH_MS : 0),
    );
    try {
      const [items] = await Promise.all([
        getServices({ refresh: measure }),
        shown,
      ]);
      if (mine !== latest.current) return false;
      setServices(items);
      setLoaded(true);
      return true;
    } catch (cause) {
      if (mine === latest.current)
        setError(
          cause instanceof Error ? cause.message : "Could not load services.",
        );
      return false;
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
    // A connection made from here shows without a reload of the page.
    const changed = () => void load(false);
    window.addEventListener(SERVICE_CONNECTIONS_CHANGED, changed);
    return () =>
      window.removeEventListener(SERVICE_CONNECTIONS_CHANGED, changed);
  }, [load]);

  const refresh = async () => {
    const answered = await load(true);
    // The server reads its configuration again only when asked for services,
    // so the adapters are read after that answer, not beside it.
    catalog.retry();
    // The sidebar shows the same connections, so it reads them again too.
    if (answered) window.dispatchEvent(new Event(SERVICE_CONNECTIONS_CHANGED));
  };

  return (
    <HomeDashboard
      services={services}
      loading={loading}
      loaded={loaded}
      error={error}
      recentPage={recentPage}
      tools={{
        ...catalog,
        loading: catalog.loading || loading,
        retry: () => void refresh(),
      }}
      onRefresh={() => void refresh()}
      onServiceRemoved={(id) =>
        setServices((current) => current.filter((service) => service.id !== id))
      }
    />
  );
}
