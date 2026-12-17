'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/icons';

import { cardsInView } from './wall-order';

/**
 * A photo thumbnail that opens the full photo over the page, not in a new tab.
 *
 * In the installed app there is no browser back button, so a new tab or a
 * plain link to the image left people with no way back. This opens a
 * full screen view that closes with the ✕ button, a tap outside the photo,
 * Escape, or the phone's own back button (it adds one history step, which
 * back takes away). Without JavaScript the link still opens the photo.
 *
 * Save photo uses the phone's own share sheet (Save Image on an iPhone), so
 * saving never leaves the app. Where that is not offered, it downloads.
 */
export async function savePhoto(photoId: string): Promise<void> {
  const url = `/api/photos/${photoId}`;
  try {
    const blob = await (await fetch(url)).blob();
    const file = new File([blob], `power-summit-${photoId}.jpg`, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  } catch {
    // Closing the share sheet without choosing counts as an error: ignore it.
  }
}

type Shown = { id: string; caption: string; by: string };

/**
 * The photos on this page, in the order they are shown, read from the page
 * itself. That way each thumbnail does not have to carry the whole list.
 */
function photosOnPage(): Shown[] {
  // Only the ones on screen (the day filter hides the rest), in the chosen sort.
  return cardsInView()
    .map((card) => card.querySelector<HTMLAnchorElement>('a[data-photo-open]'))
    .filter((a): a is HTMLAnchorElement => a !== null)
    .map((a) => ({
      id: a.dataset.photoOpen ?? '',
      caption: a.dataset.caption ?? '',
      by: a.dataset.by ?? '',
    }));
}

type Social = { liked: boolean; likes: number; comments: number | null };

/** The photo's card on the wall, with its own heart and comments buttons. */
function cardOf(photoId: string): HTMLElement | null {
  return document.getElementById(`photo-${photoId}`);
}

function readSocial(photoId: string): Social | null {
  const card = cardOf(photoId);
  const heart = card?.querySelector<HTMLButtonElement>('form button[aria-pressed]');
  if (!card || !heart) return null;
  const talk = card.querySelector<HTMLAnchorElement>('a[data-comments-open]');
  return {
    liked: heart.getAttribute('aria-pressed') === 'true',
    likes: Number(heart.textContent?.replace(/\D/g, '') || 0),
    comments: talk ? Number(talk.textContent?.replace(/\D/g, '') || 0) : null,
  };
}

/**
 * Like and comments under the open photo, like Instagram. They press the
 * buttons on the photo's own card, so the count, the points and the comment
 * sheet are the same ones; the comments slide up over the photo.
 */
function ViewerSocial({ photoId }: { photoId: string }) {
  const [social, setSocial] = useState<Social | null>(null);
  useEffect(() => {
    const card = cardOf(photoId);
    const read = () => setSocial(readSocial(photoId));
    // The first read waits a frame, then every change on the card is followed.
    const frame = requestAnimationFrame(read);
    if (!card) return () => cancelAnimationFrame(frame);
    const watch = new MutationObserver(read);
    watch.observe(card, { subtree: true, attributes: true, childList: true, characterData: true });
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [photoId]);
  if (!social) return null;
  const button =
    'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-base font-semibold text-white hover:bg-white/15';
  return (
    <div className="flex shrink-0 items-center justify-center gap-2">
      <button
        type="button"
        aria-pressed={social.liked}
        aria-label={`${social.liked ? 'Liked' : 'Like'} this photo, ${social.likes} so far`}
        onClick={() =>
          cardOf(photoId)?.querySelector<HTMLButtonElement>('form button[aria-pressed]')?.click()
        }
        className={`${button} ${social.liked ? 'text-rose-300' : ''}`}
      >
        <Icon name="heart" filled={social.liked} className="size-6" />
        <span className="tabular-nums">{social.likes}</span>
      </button>
      {social.comments !== null ? (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`Comments, ${social.comments}. Open the comments`}
          onClick={() =>
            cardOf(photoId)?.querySelector<HTMLAnchorElement>('a[data-comments-open]')?.click()
          }
          className={button}
        >
          <Icon name="message" className="size-6" />
          <span className="tabular-nums">{social.comments}</span>
        </button>
      ) : null}
    </div>
  );
}

export function PhotoOpen({
  photoId,
  caption,
  by,
  children,
}: {
  photoId: string;
  caption: string;
  /** Who shared it, when the phone was signed in. */
  by?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // The photo on screen: starts as this one, then Previous and Next move it.
  const [shown, setShown] = useState<Shown>({ id: photoId, caption, by: by ?? '' });
  const [place, setPlace] = useState<{ at: number; of: number } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLAnchorElement>(null);
  const touchX = useRef<number | null>(null);

  const step = (dir: -1 | 1) => {
    const list = photosOnPage();
    const at = list.findIndex((p) => p.id === shown.id);
    const next = list[at + dir];
    if (at < 0 || !next) return;
    setShown(next);
    setPlace({ at: at + dir + 1, of: list.length });
    // Fetch the one after it now, so the next tap is quick.
    const ahead = list[at + dir * 2];
    if (ahead) new Image().src = `/api/photos/${ahead.id}`;
  };

  useEffect(() => {
    const box = dialog.current;
    if (!box) return;
    if (!open) {
      if (box.open) box.close();
      return;
    }
    const back = opener.current;
    box.showModal();
    // One history step, so the phone's back button closes the photo.
    window.history.pushState({ photoOpen: photoId }, '');
    // Back closes the photo, unless it only closed the comments opened over it.
    const onBack = () => {
      if (window.history.state?.photoOpen === photoId) return;
      setOpen(false);
    };
    window.addEventListener('popstate', onBack);
    return () => {
      window.removeEventListener('popstate', onBack);
      if (window.history.state?.photoOpen === photoId) window.history.back();
      back?.focus();
    };
  }, [open, photoId]);

  const first = place ? place.at <= 1 : false;
  const last = place ? place.at >= place.of : false;
  const navButton =
    'grid size-12 shrink-0 place-items-center rounded-full bg-white/15 text-2xl font-bold text-white hover:bg-white/25 disabled:opacity-30';

  return (
    <>
      <a
        ref={opener}
        href={`/api/photos/${photoId}`}
        className="block"
        data-photo-open={photoId}
        data-caption={caption}
        data-by={by ?? ''}
        aria-label={caption ? `Open the photo: ${caption}` : 'Open the photo'}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          const list = photosOnPage();
          const at = list.findIndex((p) => p.id === photoId);
          setShown({ id: photoId, caption, by: by ?? '' });
          setPlace(at >= 0 ? { at: at + 1, of: list.length } : null);
          setOpen(true);
        }}
      >
        {children}
      </a>
      <dialog
        ref={dialog}
        aria-label={shown.caption || 'Photo'}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          // A tap on the dark area around the photo closes it.
          if (event.target === event.currentTarget) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') step(-1);
          if (event.key === 'ArrowRight') step(1);
        }}
        className="m-0 h-svh max-h-none w-screen max-w-none bg-black/90 p-0 text-white backdrop:bg-black/80"
      >
        {open ? (
          <div
            className="flex h-full flex-col items-center gap-3 overflow-y-auto px-4 pb-4 pt-16"
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
            // A swipe left or right moves to the next or previous photo.
            onTouchStart={(event) => {
              touchX.current = event.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(event) => {
              const startX = touchX.current;
              const endX = event.changedTouches[0]?.clientX;
              touchX.current = null;
              if (startX === null || endX === undefined) return;
              if (endX - startX > 60) step(-1);
              else if (startX - endX > 60) step(1);
            }}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute right-3 top-3 grid size-12 place-items-center rounded-full bg-white/15 text-2xl font-bold text-white hover:bg-white/25"
              aria-label="Close the photo"
              autoFocus
            >
              ✕
            </button>
            {place ? (
              <p
                className="absolute left-4 top-6 text-sm tabular-nums text-white/80"
                aria-live="polite"
              >
                {place.at} of {place.of}
              </p>
            ) : null}
            <div className="flex min-h-0 w-full flex-1 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={shown.id}
                src={`/api/photos/${shown.id}`}
                alt={shown.caption || 'A photo from the event'}
                className="max-h-[62svh] max-w-full rounded-lg object-contain"
              />
            </div>
            {/* The whole caption, however long; it scrolls if it is very long. */}
            {shown.caption ? (
              <p className="max-h-[22svh] w-full max-w-prose shrink-0 overflow-y-auto whitespace-pre-line break-words text-center text-base">
                {shown.caption}
              </p>
            ) : null}
            {shown.by ? (
              <p className="shrink-0 text-center text-sm text-white/80">Shared by {shown.by}</p>
            ) : null}
            <ViewerSocial key={shown.id} photoId={shown.id} />
            <div className="flex w-full max-w-sm shrink-0 items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => step(-1)}
                disabled={!place || first}
                className={navButton}
                aria-label="Previous photo"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => void savePhoto(shown.id)}
                className="min-h-11 rounded-full bg-white px-5 font-semibold text-black hover:bg-white/90"
              >
                Save photo
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                disabled={!place || last}
                className={navButton}
                aria-label="Next photo"
              >
                ›
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
