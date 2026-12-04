/* One bar divided into parts, with words under it. */
export function SplitBar({ value }: { value: unknown }) {
  const { label = "", segments = [] } = (value ?? {}) as {
    label?: string;
    segments?: readonly { label: string; tone: string; value: number }[];
  };
  const total = segments.reduce((sum, part) => sum + part.value, 0);
  return (
    <span className="dsui-record-split" title={label}>
      {total ? (
        <span aria-hidden="true">
          {segments.map((part) => (
            <i
              key={part.label}
              data-tone={part.tone}
              // A small part stays visible beside a large one.
              style={{ flexGrow: Math.max(part.value, total * 0.03) }}
            />
          ))}
        </span>
      ) : null}
      <small>{label}</small>
    </span>
  );
}
