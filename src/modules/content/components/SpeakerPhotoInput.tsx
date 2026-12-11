'use client';

import { useState } from 'react';

/** The longest side a speaker photo is shrunk to before it is sent. */
const MAX_SIDE = 600;

/**
 * Picks a speaker photo and shrinks it to about 600 px in the browser, so a
 * phone camera photo of several MB goes up as a light JPEG and the Speakers
 * page stays quick on hotel Wi-Fi. If the browser cannot shrink it, the
 * original is sent as it is (up to 8 MB).
 */
export function SpeakerPhotoInput({ id }: { id: string }) {
  const [note, setNote] = useState('');

  async function shrink(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      const width = Math.round(bitmap.width * scale);
      const height = Math.round(bitmap.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.86),
      );
      if (!blob || blob.size >= file.size) {
        setNote('');
        return;
      }
      const small = new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', {
        type: 'image/jpeg',
      });
      const list = new DataTransfer();
      list.items.add(small);
      input.files = list.files;
      setNote(`Made smaller for phones: ${Math.round(blob.size / 1024)} KB.`);
    } catch {
      setNote('');
    }
  }

  return (
    <>
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        Photo (square works best)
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
      <p aria-live="polite" className="mt-1 text-sm text-ink-soft">
        {note}
      </p>
    </>
  );
}
