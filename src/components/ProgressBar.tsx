/**
 * A plain progress bar, 0 to 100, with a name for screen readers. `busy`
 * adds a soft moving shine, so it is clear that work goes on between steps
 * (it stands still when the device asks for reduced motion).
 */
export function ProgressBar({
  label,
  percent,
  busy = false,
}: {
  label: string;
  percent: number;
  busy?: boolean;
}) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      className={`relative h-2.5 w-full overflow-hidden rounded-full bg-muted ${busy ? 'bar-busy' : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
        style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
      />
    </div>
  );
}
