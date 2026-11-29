/** The filters a link asks a list to open with, such as `?state=failed`. */
export function initialFilters(
  query: URLSearchParams,
  allowed: Readonly<Record<string, readonly string[]>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(allowed).flatMap(([param, values]) => {
      const value = query.get(param);
      // A value the list does not offer would fail its request.
      return value && values.includes(value) ? [[param, value]] : [];
    }),
  );
}
