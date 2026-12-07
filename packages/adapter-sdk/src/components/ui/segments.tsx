/* A few choices side by side: a view switch, or a filter with its counts. */
export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  count?: number;
  tone?: string;
}

export function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  /** What is being chosen, for screen readers. */
  label: string;
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="dsui-segments" aria-label={label}>
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          aria-pressed={value === option.value}
          data-tone={option.tone}
          onClick={() => onChange(option.value)}
        >
          {option.tone ? <i aria-hidden="true" /> : null}
          {option.label}
          {option.count === undefined ? null : (
            <b>{option.count.toLocaleString("en-US")}</b>
          )}
        </button>
      ))}
    </fieldset>
  );
}
