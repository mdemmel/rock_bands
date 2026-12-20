interface FacetSelectProps<T extends string | number> {
  label: string;
  value: T | null;
  options: { value: T; label: string }[];
  /** Label of the "no filter" choice. */
  allLabel: string;
  onChange: (value: T | null) => void;
}

/** A labelled drop-down filter with an "all" choice. */
export function FacetSelect<T extends string | number>({ label, value, options, allLabel, onChange }: FacetSelectProps<T>) {
  return (
    <label className="facet">
      <span className="facet__label">{label}</span>
      <select
        value={value === null ? '' : String(value)}
        onChange={(e) => {
          const picked = options.find((o) => String(o.value) === e.target.value);
          onChange(picked ? picked.value : null);
        }}
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
