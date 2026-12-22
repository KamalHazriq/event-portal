/**
 * Saving a picture from the browser, the way that works on each device.
 * See save-file.test.ts.
 */
export type SaveWay = 'share' | 'files' | 'zip';

/**
 * iPhones and iPads: the share sheet (Save Image), since the installed app
 * cannot download. Android: a download, which lands in the gallery; many
 * photos are one download each. Laptops: a download; many photos are one zip.
 *
 * Do not go by `navigator.canShare` alone: Windows says yes, and its share
 * window has no way to save.
 */
export function saveWay(userAgent: string, touchPoints: number): SaveWay {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'share';
  // An iPad says it is a Mac; a real Mac has no touch screen.
  if (/Macintosh/.test(userAgent) && touchPoints > 1) return 'share';
  return /Android/.test(userAgent) ? 'files' : 'zip';
}

/** Saves to the device's Downloads. */
export function downloadBlob(blob: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp' };

/** Fetches one picture and saves it, without leaving the page. `name` has no extension. */
export async function savePicture(url: string, name: string): Promise<void> {
  let blob: Blob;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`server answered ${response.status}`);
    blob = await response.blob();
  } catch {
    window.alert('The picture could not be saved. Check your internet and try again.');
    return;
  }
  const file = new File([blob], `${name}.${EXTENSIONS[blob.type] ?? 'jpg'}`, {
    type: blob.type || 'image/jpeg',
  });
  if (
    saveWay(navigator.userAgent, navigator.maxTouchPoints) === 'share' &&
    navigator.canShare?.({ files: [file] })
  ) {
    // Closing the share sheet without choosing counts as an error: ignore it.
    await navigator.share({ files: [file] }).catch(() => undefined);
    return;
  }
  downloadBlob(blob, file.name);
}
