/**
 * What a page shows for the moment the server is still building it, so a tap
 * moves you at once. Instead of a spinner on an empty screen, it shows soft
 * grey blocks in the shape of a page, a small gold hexagon and a thin
 * bar along the top, so the
 * swap to the real page is calm. It fades in after a beat, so a fast page
 * shows nothing at all.
 */
export function PageLoading() {
  return (
    <div className="page-loading min-h-[75svh] space-y-4" role="status" aria-label="Loading">
      <div aria-hidden="true" className="page-loading-bar" />
      <div aria-hidden="true" className="space-y-4">
        <div className="flex items-center gap-3">
          {/* A small gold hexagon, the event's shape, breathing gently. */}
          <svg viewBox="0 0 24 28" className="page-loading-hex size-7 shrink-0">
            <polygon points="12,1 23,7.5 23,20.5 12,27 1,20.5 1,7.5" />
          </svg>
          <div className="skeleton h-8 w-2/3 max-w-sm" />
        </div>
        <div className="skeleton h-4 w-1/2 max-w-xs" />
        <div className="skeleton h-28" />
        <div className="skeleton h-28" />
        <div className="skeleton h-28" />
      </div>
    </div>
  );
}
