/**
 * What a page shows for the moment the server is still building it, so a tap
 * moves you at once. Instead of a spinner on an empty screen, it shows soft
 * grey blocks in the shape of a page and a thin bar along the top, so the
 * swap to the real page is calm. It fades in after a beat, so a fast page
 * shows nothing at all.
 */
export function PageLoading() {
  return (
    <div className="page-loading min-h-[75vh] space-y-4" role="status" aria-label="Loading">
      <div aria-hidden="true" className="page-loading-bar" />
      <div aria-hidden="true" className="space-y-4">
        <div className="skeleton h-8 w-2/3 max-w-sm" />
        <div className="skeleton h-4 w-1/2 max-w-xs" />
        <div className="skeleton h-28" />
        <div className="skeleton h-28" />
        <div className="skeleton h-28" />
      </div>
    </div>
  );
}
