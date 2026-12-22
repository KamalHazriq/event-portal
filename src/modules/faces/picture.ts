/**
 * The selfie, in the browser: made smaller and saved as a JPEG before it is
 * sent, so a big camera photo uploads quickly on a weak signal.
 */

/**
 * A picture drawn onto a canvas no wider or taller than maxSide. The
 * browser turns it the right way up.
 */
export async function pictureFrom(source: Blob, maxSide: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(source);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The canvas as a JPEG file. */
export function toJpeg(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no picture'))), 'image/jpeg', quality),
  );
}
