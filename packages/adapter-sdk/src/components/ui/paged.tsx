import { Button, Select } from "@northgraindata/dsui-ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { DataSource } from "../../resource";
import type { ServerFilter, ServerPagination } from "../primitives/paging";
import type { ComponentProps } from "../runtime";
import { WorkbenchIcon } from "./icons";
import { Mark } from "./mark";
import {
  initialPageState,
  lastOffset,
  type PageState,
  pageRequest,
  pageSummary,
  readPage,
} from "./page-state";
import { Segments } from "./segments";

/** How long typing must pause before a search is sent. */
const SEARCH_DELAY_MS = 300;
const rememberedPages = new WeakMap<
  object,
  Map<string, { asked: string; state: PageState }>
>();

function pageStateKey(source: DataSource | undefined): string | undefined {
  if (!source) return undefined;
  return `${source.resourceId}:${JSON.stringify(source.input)}`;
}

/**
 * One page of a server-paged source. The previous page stays on screen while
 * the next one loads, so the content below does not jump.
 */
export function usePagedSource(
  client: ComponentProps["client"],
  source: DataSource | undefined,
  paging: ServerPagination | undefined,
) {
  // Another source, such as another DAG's runs, starts from its first page,
  // and so does a link that asks for other filters.
  const asked = JSON.stringify(paging?.initial ?? {});
  const key = pageStateKey(source);
  const [owned, setOwned] = useState(() => ({
    key,
    asked,
    state:
      (key && rememberedPages.get(client)?.get(key)?.asked === asked
        ? rememberedPages.get(client)?.get(key)?.state
        : undefined) ?? initialPageState(paging?.pageSize, paging?.initial),
  }));
  const same = owned.key === key && owned.asked === asked;
  const state = same
    ? owned.state
    : ((key && rememberedPages.get(client)?.get(key)?.asked === asked
        ? rememberedPages.get(client)?.get(key)?.state
        : undefined) ?? initialPageState(paging?.pageSize, paging?.initial));
  if (!same) setOwned({ key, asked, state });
  const setState = useCallback(
    (change: (now: PageState) => PageState) =>
      setOwned((now) => {
        const next = { ...now, state: change(now.state) };
        if (key) {
          const pages = rememberedPages.get(client) ?? new Map();
          pages.set(key, { asked, state: next.state });
          rememberedPages.set(client, pages);
        }
        return next;
      }),
    [asked, client, key],
  );
  const [typed, setTyped] = useState(state.search);
  const [page, setPage] = useState<ReturnType<typeof readPage>>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (typed.trim() === state.search.trim()) return;
    const timer = setTimeout(
      () => setState((now) => ({ ...now, search: typed, offset: 0 })),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [typed, state.search, setState]);

  const request = useMemo(
    () =>
      source && paging
        ? { ...source, input: pageRequest(source.input, state) }
        : undefined,
    [source, paging, state],
  );

  useEffect(() => {
    void version;
    if (!request) return;
    let active = true;
    const accept = (value: unknown) => {
      if (!active) return;
      const next = readPage(value);
      setLoading(false);
      if (!next) {
        setError("The source did not return a page of records.");
        return;
      }
      setError(undefined);
      // Records were removed and this page no longer exists.
      if (!next.items.length && request.input.offset && next.total)
        setState((now) => ({
          ...now,
          offset: lastOffset(next.total, now.size),
        }));
      else setPage(next);
    };
    const fail = (cause: unknown) => {
      if (!active) return;
      setLoading(false);
      setError(
        cause instanceof Error ? cause.message : "Could not load records",
      );
    };
    setLoading(true);
    if (client.watchResource) {
      const stop = client.watchResource(request, accept, fail);
      return () => {
        active = false;
        stop();
      };
    }
    client.executeResource(request).then(accept, fail);
    return () => {
      active = false;
    };
  }, [client, request, version, setState]);

  const narrowed =
    state.search.trim() !== "" || Object.values(state.filters).some(Boolean);
  return {
    page,
    error,
    loading,
    state,
    setState,
    typed,
    setTyped,
    narrowed,
    /** Sets one filter of the source, or its order, from the first page. */
    choose: (param: string, value: string) =>
      setState((now) => ({
        ...now,
        offset: 0,
        filters: { ...now.filters, [param]: value },
      })),
    clear: () => {
      setTyped("");
      setState((now) => ({ ...now, search: "", filters: {}, offset: 0 }));
    },
    reload: () => setVersion((value) => value + 1),
  };
}

export type PagedSource = ReturnType<typeof usePagedSource>;

export function PagedToolbar({
  paging,
  paged,
  filtersFirst = false,
}: {
  paging: ServerPagination;
  paged: PagedSource;
  /** Segments lead; the search and the other filters sit at the end. */
  filtersFirst?: boolean;
}) {
  if (!paging.search && !paging.filters?.length) return null;
  // A filter the source cannot apply is not offered.
  const offered = (paging.filters ?? []).filter(
    (filter) => paged.page?.supports?.includes(filter.param) ?? true,
  );
  const search = paging.search ? (
    <label className="dsui-list-search">
      <WorkbenchIcon name="search" size={14} />
      <input
        type="search"
        value={paged.typed}
        onChange={(event) => paged.setTyped(event.target.value)}
        placeholder={paging.search}
        aria-label={paging.search}
      />
    </label>
  ) : null;
  const filtersOf = (filters: readonly ServerFilter[]) =>
    filters.map((filter) => (
      <PagedFilter key={filter.param} filter={filter} paged={paged} />
    ));
  const segments = offered.filter((filter) => filter.style === "segments");
  const selects = offered.filter((filter) => filter.style !== "segments");
  return (
    <div className="dsui-paged-toolbar" data-stacked={paging.stacked}>
      {paging.stacked ? (
        <>
          {segments.length ? (
            <div className="dsui-paged-row">{filtersOf(segments)}</div>
          ) : null}
          {search}
        </>
      ) : filtersFirst && segments.length ? (
        <>
          {filtersOf(segments)}
          <span className="dsui-toolbar-grow" />
          {search}
        </>
      ) : (
        <>
          {search}
          {filtersOf(segments)}
        </>
      )}
      {filtersOf(selects)}
    </div>
  );
}

type FilterOption = ServerFilter["options"][number] & { image?: string };

function PagedFilter({
  filter,
  paged,
}: {
  filter: ServerFilter;
  paged: PagedSource;
}) {
  const chosen = paged.state.filters[filter.param] ?? "";
  const choose = (value: string) => paged.choose(filter.param, value);
  const options: FilterOption[] = filter.options.length
    ? [...filter.options]
    : (paged.page?.choices?.[filter.param] ?? []).map((choice) =>
        typeof choice === "string" ? { label: choice, value: choice } : choice,
      );
  const marked =
    options.some((option) => option.image || option.icon) ||
    Boolean(filter.fallbackIcon);
  return filter.style === "segments" ? (
    <Segments
      label={filter.label}
      value={chosen}
      onChange={choose}
      options={[{ label: filter.label, value: "" }, ...options].map(
        (option: ServerFilter["options"][number]) => ({
          ...option,
          count: paged.page?.counts?.[filter.param]?.[option.value],
        }),
      )}
    />
  ) : (
    <Select
      ariaLabel={filter.label}
      // Radix keeps "" for "nothing chosen", so "any" has its own value.
      value={chosen || "*"}
      onValueChange={(next) => choose(next === "*" ? "" : next)}
      options={[{ label: filter.label, value: "*" }, ...options].map(
        ({ label, value, image, icon }: FilterOption) => ({
          label,
          value,
          ...(marked
            ? {
                icon: image ? (
                  <Mark image={image} fallback="plug" />
                ) : (
                  <WorkbenchIcon
                    name={icon ?? filter.fallbackIcon ?? "plug"}
                    size={14}
                  />
                ),
              }
            : {}),
        }),
      )}
    />
  );
}

/** The sizes a list of records can be read in. */
const SIZES = ["25", "50", "100"];

/** The footer of a records table, inside its frame. */
export function RecordPager({ paged }: { paged: PagedSource }) {
  const total = paged.page?.total ?? 0;
  const shown = paged.page?.items.length ?? 0;
  const { offset, size } = paged.state;
  const page = Math.floor(offset / size);
  const pages = Math.max(1, Math.ceil(total / size));
  const move = (next: number) =>
    paged.setState((now) => ({ ...now, offset: next * now.size }));
  return (
    <nav className="dsui-record-pager" aria-label="Pages">
      <span aria-live="polite">{pageSummary(offset, shown, total)}</span>
      <span className="dsui-toolbar-grow" />
      <span aria-hidden="true">Rows</span>
      <Select
        ariaLabel="Rows per page"
        size="small"
        value={String(size)}
        onValueChange={(next) =>
          paged.setState((now) => ({ ...now, offset: 0, size: Number(next) }))
        }
        options={SIZES.map((value) => ({ value, label: value }))}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label="Previous page"
        disabled={page === 0 || paged.loading}
        onClick={() => move(page - 1)}
      >
        <span aria-hidden="true">‹</span>
      </Button>
      <span>
        Page {page + 1} of {pages}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Next page"
        disabled={page + 1 >= pages || paged.loading}
        onClick={() => move(page + 1)}
      >
        <span aria-hidden="true">›</span>
      </Button>
    </nav>
  );
}

export function Pager({ paged }: { paged: PagedSource }) {
  const total = paged.page?.total ?? 0;
  const shown = paged.page?.items.length ?? 0;
  const { offset, size } = paged.state;
  const move = (next: number) =>
    paged.setState((now) => ({ ...now, offset: next }));
  return (
    <nav className="dsui-pager" aria-label="Pages">
      <span aria-live="polite">{pageSummary(offset, shown, total)}</span>
      <Button
        variant="ghost"
        size="small"
        disabled={offset === 0 || paged.loading}
        onClick={() => move(Math.max(0, offset - size))}
      >
        Previous
      </Button>
      <Button
        variant="ghost"
        size="small"
        disabled={offset + size >= total || paged.loading}
        onClick={() => move(offset + size)}
      >
        Next
      </Button>
    </nav>
  );
}
