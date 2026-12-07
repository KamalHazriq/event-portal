'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * A photo thumbnail that opens the full photo over the page, not in a new tab.
 *
 * In the installed app there is no browser back button, so a new tab or a
 * plain link to the image left people with no way back. This opens a
 * full screen view that closes with the ✕ button, a tap outside the photo,
 * Escape, or the phone's own back button (it adds one history step, which
 * back takes away). Without JavaScript the link still opens the photo.
 */
export function PhotoOpen({
  photoId,
  caption,
  children,
}: {
  photoId: string;
  caption: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLAnchorElement>(null);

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
    const onBack = () => setOpen(false);
    window.addEventListener('popstate', onBack);
    return () => {
      window.removeEventListener('popstate', onBack);
      if (window.history.state?.photoOpen === photoId) window.history.back();
      back?.focus();
    };
  }, [open, photoId]);

  return (
    <>
      <a
        ref={opener}
        href={`/api/photos/${photoId}`}
        className="block"
        aria-label={caption ? `Open the photo: ${caption}` : 'Open the photo'}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </a>
      <dialog
        ref={dialog}
        aria-label={caption || 'Photo'}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          // A tap on the dark area around the photo closes it.
          if (event.target === event.currentTarget) setOpen(false);
        }}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/90 p-0 text-white backdrop:bg-black/80"
      >
        {open ? (
          <div
            className="flex h-full flex-col items-center justify-center gap-3 p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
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
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/photos/${photoId}`}
              alt={caption || 'A photo from the event'}
              className="max-h-[80dvh] max-w-full rounded-lg object-contain"
            />
            {caption ? <p className="max-w-prose text-center text-base">{caption}</p> : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}
