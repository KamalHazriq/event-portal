'use client';

import { useState } from 'react';

/** The longest side a speaker photo is shrunk to before it is sent. */
const MAX_SIDE = 800;

/**
 * True when the picture's top corners are see-through: a photo with its
 * background removed, which the Speakers page lets stand out of its frame.
 */
function hasClearCorners(ctx: CanvasRenderingContext2D, width: number): boolean {
  const size = Math.max(1, Math.round(width * 0.04));
  const corners = [
    ctx.getImageData(0, 0, size, size).data,
    ctx.getImageData(width - size, 0, size, size).data,
  ];
  return corners.every((data) => {
    for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 255) > 16) return false;
    return true;
  });
}

/**
 * For a cut-out photo: a canvas cropped to the person, without the empty
 * see-through space around them, so the head sits at the very top and can
 * rise above the frame on the Speakers page.
 */
function trimmed(source: HTMLCanvasElement, ctx: CanvasRenderingContext2D): HTMLCanvasElement {
  const { width, height } = source;
  const data = ctx.getImageData(0, 0, width, height).data;
  let top = height;
  let left = width;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 16) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  if (right < 0) return source;
  const out = document.createElement('canvas');
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  out
    .getContext('2d')
    ?.drawImage(source, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/**
 * Picks a speaker photo and shrinks it in the browser, so a phone camera
 * photo of several MB goes up light and the Speakers page stays quick on
 * hotel Wi-Fi. A photo with its background removed keeps it see-through
 * (WebP or PNG); anything else goes up as JPEG. If the browser cannot
 * shrink it, the original is sent as it is (up to 8 MB).
 */
export function SpeakerPhotoInput({ id }: { id: string }) {
  const [note, setNote] = useState('');
  const [cutout, setCutout] = useState(false);

  async function shrink(input: HTMLInputElement) {
    const file = input.files?.[0];
    setCutout(false);
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      const width = Math.round(bitmap.width * scale);
      const height = Math.round(bitmap.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();
      const clear = file.type !== 'image/jpeg' && hasClearCorners(ctx, width);
      setCutout(clear);
      const blob = await new Promise<Blob | null>((resolve) =>
        clear
          ? trimmed(canvas, ctx).toBlob(resolve, 'image/webp', 0.9)
          : canvas.toBlob(resolve, 'image/jpeg', 0.86),
      );
      const cutoutNote = clear ? ' Background removed, so it will stand out of its frame.' : '';
      // A cut-out is always sent trimmed; another photo only when it got smaller.
      if (!blob || (!clear && blob.size >= file.size)) {
        setNote(cutoutNote.trim());
        return;
      }
      const extension =
        blob.type === 'image/webp' ? '.webp' : blob.type === 'image/png' ? '.png' : '.jpg';
      const small = new File([blob], file.name.replace(/\.\w+$/, '') + extension, {
        type: blob.type,
      });
      const list = new DataTransfer();
      list.items.add(small);
      input.files = list.files;
      setNote(`Made smaller for phones: ${Math.round(blob.size / 1024)} KB.${cutoutNote}`);
    } catch {
      setNote('');
    }
  }

  return (
    <>
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        Photo (head and shoulders; with the background removed it stands out in 3D)
      </label>
      <input
        id={id}
        name="file"
        type="file"
        required
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void shrink(e.currentTarget)}
        className="mt-1 block min-h-11 max-w-full text-sm text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-canvas file:px-4 file:font-semibold file:text-ink hover:file:border-primary"
      />
      <input type="hidden" name="cutout" value={cutout ? '1' : ''} />
      <p aria-live="polite" className="mt-1 text-sm text-ink-soft">
        {note}
      </p>
    </>
  );
}
