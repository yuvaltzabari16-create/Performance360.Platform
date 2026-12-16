/** A 1–5 answer as five large tap targets (radio buttons underneath, so it works without JavaScript). */
export function ScaleInput({ name, label, hint, value, compact = false }: { name: string; label: string; hint: string; value: number | null | undefined; compact?: boolean }) {
  const buttons = (
    <div className="flex flex-1 gap-1.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className="relative flex-1">
          <input type="radio" name={name} value={n} defaultChecked={value === n} className="peer absolute inset-0 size-full cursor-pointer opacity-0" />
          <span className="num flex h-11 cursor-pointer items-center justify-center rounded-xl bg-canvas/80 text-[15px] font-medium ring-1 ring-inset ring-line transition-colors peer-checked:bg-brand-600 peer-checked:text-on-brand peer-checked:ring-brand-600 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300">{n}</span>
        </label>
      ))}
    </div>
  );
  if (!compact) {
    return (
      <fieldset>
        <legend className="text-sm font-medium text-ink">{label}</legend>
        <p className="mb-1.5 text-xs text-muted">{hint}</p>
        {buttons}
      </fieldset>
    );
  }
  return (
    <fieldset>
      <legend className="sr-only">{`${label} (${hint})`}</legend>
      <div className={"flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4"}>
        <div aria-hidden className="flex items-baseline justify-between gap-3 sm:block sm:w-44 sm:shrink-0">
          <div className="text-sm font-medium text-ink">{label}</div>
          <div className="text-xs text-muted">{hint}</div>
        </div>
        {buttons}
      </div>
    </fieldset>
  );
}
