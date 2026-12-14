'use client';

import { useEffect, useRef, useState } from 'react';

import { shrinkPhoto } from '../compress';
import { Icon } from '@/components/icons';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { PHOTO_LIMITS } from '../logic';

type Sent = { url: string; caption: string };
type Picked = { id: number; file: File; preview: string; caption: string };

const MAX_AT_ONCE = 3;

/**
 * Choose up to three photos, see them, add a caption if you like, then press
 * Share. Shrunk on the phone first, so it goes quickly on hotel Wi-Fi, and
 * the hidden location details never leave the phone.
 */
export function PhotoUploader({
  alreadySent,
  moderated = true,
  highQuality = false,
}: {
  alreadySent: number;
  /** False when the secretariat has switched approval off. */
  moderated?: boolean;
  /** Photos go to object storage: send them larger and sharper. */
  highQuality?: boolean;
}) {
  const [sent, setSent] = useState(alreadySent);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [waiting, setWaiting] = useState(false); // photos held for the connection
  const [history, setHistory] = useState<Sent[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const counter = useRef(0);

  const choose = (files: FileList | null) => {
    setProblem('');
    if (!files) return;
    const room = MAX_AT_ONCE - picked.length;
    const next = [...files].slice(0, Math.max(0, room)).map((file) => ({
      id: ++counter.current,
      file,
      preview: URL.createObjectURL(file),
      caption: '',
    }));
    if (files.length > room) setProblem(`Up to ${MAX_AT_ONCE} photos at a time.`);
    setPicked((p) => [...p, ...next]);
    if (input.current) input.current.value = '';
  };

  const setCaption = (id: number, caption: string) =>
    setPicked((p) => p.map((x) => (x.id === id ? { ...x, caption } : x)));

  const remove = (id: number) => {
    setPicked((p) => {
      const gone = p.find((x) => x.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return p.filter((x) => x.id !== id);
    });
  };

  const share = async () => {
    if (picked.length === 0 || busy) return;
    setBusy(true);
    setProblem('');
    const failed: Picked[] = [];
    let total = sent;
    for (const item of picked) {
      try {
        const { image, thumbnail } = await shrinkPhoto(item.file, highQuality);
        const body = new FormData();
        body.set('image', image, 'photo.jpg');
        body.set('thumbnail', thumbnail, 'thumb.jpg');
        body.set('caption', item.caption.trim());
        const response = await fetch('/api/photos', { method: 'POST', body });
        const result = (await response.json().catch(() => null)) as
          { ok: true; sent: number } | { ok: false; message: string } | null;
        if (result?.ok) {
          total = result.sent;
          setHistory((h) =>
            [{ url: URL.createObjectURL(thumbnail), caption: item.caption.trim() }, ...h].slice(
              0,
              9,
            ),
          );
          URL.revokeObjectURL(item.preview);
        } else {
          failed.push(item);
          setProblem(result?.message ?? 'It did not arrive. Try again.');
        }
      } catch (error) {
        failed.push(item);
        // A fetch that cannot reach the server is a connection problem: the photos are kept.
        if (error instanceof TypeError && !navigator.onLine) {
          setWaiting(true);
          setProblem(
            'No connection. Your photos are kept here and will be sent when the connection is back.',
          );
        } else {
          setProblem('This device could not read that photo. Try another one.');
        }
      }
    }
    setSent(total);
    setPicked(failed);
    setBusy(false);
  };

  // A photo chosen while the page was still loading, before this script was
  // ready to hear it: take it up now, so it is not silently dropped.
  useEffect(() => {
    if (input.current?.files?.length) choose(input.current.files);
    // Once, on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back online with photos held: send them without anyone pressing anything.
  useEffect(() => {
    if (!waiting) return;
    const retry = () => {
      setWaiting(false);
      void share();
    };
    window.addEventListener('online', retry, { once: true });
    return () => window.removeEventListener('online', retry);
    // share reads the current photos; it is re-created each render, which is what we want.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, picked]);

  return (
    <div className="space-y-4">
      {sent > 0 ? (
        <p className="text-ink">
          <span className="text-2xl font-bold tabular-nums">{sent}</span>{' '}
          {sent === 1 ? 'photo' : 'photos'} shared from this device. Thank you for sharing.
        </p>
      ) : null}

      <div className={cardClass('space-y-3')}>
        {picked.length < MAX_AT_ONCE ? (
          <label className="pressable flex min-h-14 cursor-pointer items-center justify-center rounded-lg bg-primary px-4 font-bold text-on-primary">
            {picked.length === 0 ? 'Choose or take photos (up to 3)' : 'Add another photo'}
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => choose(e.target.files)}
            />
          </label>
        ) : null}
        {picked.length === 0 ? (
          <p className="text-center text-sm text-ink-soft">
            To pick several at once, press and hold the first photo, then tap the others.
          </p>
        ) : null}

        {picked.map((item, i) => (
          <div key={item.id} className="space-y-2 rounded-lg border border-line bg-canvas p-2">
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.preview}
                alt={`Photo ${i + 1} you chose`}
                className="max-h-64 w-full rounded-md bg-canvas object-contain"
              />
              {/* Take it off the list: a round X on the photo's corner. */}
              <button
                type="button"
                onClick={() => remove(item.id)}
                disabled={busy}
                aria-label={`Remove photo ${i + 1}`}
                className="absolute right-2 top-2 inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-bold text-[#B42318] shadow-lg ring-2 ring-[#B42318]/30 transition hover:bg-[#FEE4E2] disabled:opacity-50"
              >
                <Icon name="close" className="size-5" />
                Remove
              </button>
            </div>
            <label className="block">
              <span className="sr-only">Caption for photo {i + 1} (optional)</span>
              <input
                type="text"
                value={item.caption}
                onChange={(e) => setCaption(item.id, e.target.value)}
                maxLength={PHOTO_LIMITS.maxCaption}
                placeholder="Add a caption (optional)"
                disabled={busy}
                className={fieldClass('block w-full')}
              />
              {item.caption.length > PHOTO_LIMITS.softCaption ? (
                <span
                  className="mt-1 block text-sm font-semibold text-[#B54708]"
                  aria-live="polite"
                >
                  {item.caption.length} characters. Long captions may be cut short on the big
                  screen.
                </span>
              ) : null}
            </label>
          </div>
        ))}

        {picked.length > 0 ? (
          <button
            type="button"
            onClick={() => void share()}
            disabled={busy}
            className={buttonClass('primary', 'lg', 'w-full')}
          >
            {busy
              ? 'Sharing…'
              : picked.length === 1
                ? 'Share this photo'
                : `Share these ${picked.length} photos`}
          </button>
        ) : null}

        {problem ? (
          <p role="alert" className="text-sm font-semibold text-warning">
            {problem}
          </p>
        ) : null}
      </div>

      {history.length > 0 ? (
        <ul aria-live="polite" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {history.map((item, i) => (
            <li key={i} className="overflow-hidden rounded-lg border border-line bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.url}
                alt={item.caption || 'Your photo'}
                className="aspect-square w-full object-cover"
              />
              <p className="truncate px-2 py-1 text-xs text-ink">
                <span className="font-semibold text-success">
                  {moderated ? 'Sent, waiting for approval' : 'On the wall'}
                </span>
                {item.caption ? ` · ${item.caption}` : ''}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
