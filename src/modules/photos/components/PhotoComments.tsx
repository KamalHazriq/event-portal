'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/icons';
import { buttonClass, fieldClass } from '@/components/ui/classes';
import { COMMENT_MESSAGES, MAX_COMMENT } from '@/modules/talk/logic';

import { cardsInView } from './wall-order';

export type SheetComment = { id: string; text: string; name: string; when: string };

/** Two letters for the round badge beside each comment. */
function initials(name: string): string {
  const parts = name
    .replace(/\b(bin|binti|bt|b|a\/l|a\/p)\b\.?/gi, ' ')
    .split(/\s+/)
    .filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

/**
 * Set while Previous or Next hands the window from one photo to the next, so
 * the history step is passed on instead of taken back and added again.
 */
let handingOver = false;

/** The comment buttons of the photos on screen, in the order they are shown. */
function openersInView(): HTMLAnchorElement[] {
  return cardsInView()
    .map((card) => card.querySelector<HTMLAnchorElement>('a[data-comments-open]'))
    .filter((a): a is HTMLAnchorElement => a !== null);
}

/**
 * The comments on one photo, like Instagram: a speech bubble with the count
 * on the card, which opens the comments over the page. On a phone they come
 * up from the bottom as a sheet (drag the top down, tap outside, or press
 * back to close), with the caption pinned at the top and the box to write
 * in kept at the bottom. On a laptop they open beside the photo.
 *
 * Without JavaScript the bubble is a link to the page with this photo's
 * comments open, and the form posts as before.
 */
export function PhotoComments({
  photoId,
  caption,
  by,
  comments: fromPage,
  canComment,
  startOpen = false,
  notice,
}: {
  photoId: string;
  caption: string;
  /** Who shared it, when names are shown. */
  by?: string;
  comments: SheetComment[];
  /** Signed in with a name, so a comment carries it. */
  canComment: boolean;
  /** Opened by the address (after a post without the script). */
  startOpen?: boolean;
  /** The result of that post, shown inside. */
  notice?: { text: string; good: boolean };
}) {
  const [open, setOpen] = useState(startOpen);
  // Comments posted from here, until the page's own list includes them.
  const [added, setAdded] = useState<SheetComment[]>([]);
  const comments = [...fromPage, ...added.filter((a) => !fromPage.some((c) => c.id === a.id))];
  const [message, setMessage] = useState(notice);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLAnchorElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    const box = dialog.current;
    if (!box) return;
    if (!open) {
      if (box.open) box.close();
      return;
    }
    const back = opener.current;
    box.showModal();
    list.current?.scrollTo({ top: list.current.scrollHeight });
    // One history step, so the phone's back button closes the sheet. Coming
    // from Previous or Next, it takes over the step that is already there.
    if (handingOver) {
      handingOver = false;
      window.history.replaceState({ photoComments: photoId }, '');
    } else {
      window.history.pushState({ photoComments: photoId }, '');
    }
    const onBack = () => setOpen(false);
    window.addEventListener('popstate', onBack);
    return () => {
      window.removeEventListener('popstate', onBack);
      if (handingOver) return;
      if (window.history.state?.photoComments === photoId) window.history.back();
      back?.focus();
    };
  }, [open, photoId]);

  const close = () => {
    setOpen(false);
    setDrag(0);
  };

  // Previous and Next: the comments of the photo before or after this one.
  const [place, setPlace] = useState<{ at: number; of: number } | null>(null);
  const step = (dir: -1 | 1) => {
    const all = openersInView();
    const target = all[all.findIndex((a) => a.dataset.commentsOpen === photoId) + dir];
    if (!target) return;
    handingOver = true;
    setOpen(false);
    target.click();
  };

  // Drag the top of the sheet down to close it, like a phone's own sheets.
  const dragHandlers = {
    onTouchStart: (event: React.TouchEvent) => {
      startY.current = event.touches[0]?.clientY ?? null;
    },
    onTouchMove: (event: React.TouchEvent) => {
      if (startY.current === null) return;
      const y = event.touches[0]?.clientY ?? startY.current;
      setDrag(Math.max(0, y - startY.current));
    },
    onTouchEnd: () => {
      startY.current = null;
      if (drag > 90) close();
      else setDrag(0);
    },
  };

  const count = comments.length;

  return (
    <>
      <a
        ref={opener}
        href={`/photos?open=${encodeURIComponent(photoId)}#photo-${photoId}`}
        data-comments-open={photoId}
        aria-haspopup="dialog"
        aria-label={`Comments, ${count}. Open the comments`}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          setMessage(undefined);
          const all = openersInView();
          setPlace({
            at: all.findIndex((a) => a.dataset.commentsOpen === photoId),
            of: all.length,
          });
          setOpen(true);
        }}
        className="pressable inline-flex min-h-11 items-center gap-1 rounded-full px-1.5 text-sm font-semibold text-ink no-underline hover:bg-canvas"
      >
        <Icon name="message" className="size-5" />
        <span className="tabular-nums">{count}</span>
      </a>

      <dialog
        ref={dialog}
        aria-labelledby={`comments-h-${photoId}`}
        onClose={close}
        onClick={(event) => {
          // A tap on the dimmed page around the sheet closes it.
          if (event.target === event.currentTarget) close();
        }}
        onKeyDown={(event) => {
          // Arrow keys step through the photos, unless typing a comment.
          if (event.target instanceof HTMLInputElement) return;
          if (event.key === 'ArrowLeft') step(-1);
          if (event.key === 'ArrowRight') step(1);
        }}
        className="photo-sheet"
        style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
      >
        {open ? (
          <div className="photo-sheet-body">
            {/* The photo itself, beside the comments on a wider screen. */}
            <div className="photo-sheet-photo" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/photos/${photoId}`} alt="" />
            </div>

            <div className="flex min-h-0 flex-col">
              <div className="shrink-0 border-b border-line" {...dragHandlers}>
                <span aria-hidden="true" className="photo-sheet-handle" />
                <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-1 sm:pt-3">
                  <h2 id={`comments-h-${photoId}`} className="text-base font-bold text-ink">
                    Comments
                  </h2>
                  {/* On a laptop, move to the photo before or after without closing. */}
                  <span className="ml-auto hidden items-center gap-1 sm:inline-flex">
                    <button
                      type="button"
                      onClick={() => step(-1)}
                      disabled={!place || place.at <= 0}
                      aria-label="Previous photo"
                      className="grid size-11 place-items-center rounded-full text-2xl text-ink-soft hover:bg-canvas disabled:opacity-30"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={() => step(1)}
                      disabled={!place || place.at < 0 || place.at >= place.of - 1}
                      aria-label="Next photo"
                      className="grid size-11 place-items-center rounded-full text-2xl text-ink-soft hover:bg-canvas disabled:opacity-30"
                    >
                      ›
                    </button>
                  </span>
                  <button
                    type="button"
                    onClick={close}
                    aria-label="Close the comments"
                    className="grid size-11 place-items-center rounded-full text-xl text-ink-soft hover:bg-canvas"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <ol ref={list} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
                {/* The caption stays at the top, so it is clear what people are answering. */}
                {caption || by ? (
                  <li className="flex gap-3 border-b border-line pb-3">
                    <span aria-hidden="true" className="photo-sheet-avatar bg-[#E2A93B]/25">
                      {by ? initials(by) : '📷'}
                    </span>
                    <p className="min-w-0 text-sm text-ink">
                      {by ? <b className="mr-1.5">{by}</b> : null}
                      <span className="whitespace-pre-line break-words">{caption}</span>
                    </p>
                  </li>
                ) : null}
                {count === 0 ? (
                  <li className="py-6 text-center text-sm text-ink-soft">
                    No comments yet. Start the conversation.
                  </li>
                ) : (
                  comments.map((c) => (
                    <li key={c.id} className="flex gap-3">
                      <span aria-hidden="true" className="photo-sheet-avatar">
                        {initials(c.name)}
                      </span>
                      <div className="min-w-0 text-sm">
                        <p className="text-ink">
                          <b className="mr-1.5">{c.name}</b>
                          <span className="break-words">{c.text}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-ink-soft">{c.when}</p>
                      </div>
                    </li>
                  ))
                )}
              </ol>

              {/* The box to write in stays at the bottom. */}
              <div className="shrink-0 border-t border-line px-4 py-3">
                {message ? (
                  <p
                    role="status"
                    className={`mb-2 text-sm font-semibold ${message.good ? 'text-success' : 'text-warning'}`}
                  >
                    {message.text}
                  </p>
                ) : null}
                {canComment ? (
                  <form
                    action="/api/photos/social"
                    method="post"
                    className="flex items-center gap-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (busy) return;
                      const form = event.currentTarget;
                      setBusy(true);
                      try {
                        const res = await fetch('/api/photos/social', {
                          method: 'POST',
                          body: new FormData(form),
                          headers: { Accept: 'application/json' },
                        });
                        const json = (await res.json().catch(() => ({}))) as {
                          state?: string;
                          comment?: { id: string; text: string; name: string } | null;
                        };
                        const state = json.state ?? 'slow-down';
                        if (json.comment) {
                          setAdded((now) => [...now, { ...json.comment!, when: 'Just now' }]);
                          setMessage(undefined);
                          requestAnimationFrame(() =>
                            list.current?.scrollTo({
                              top: list.current.scrollHeight,
                              behavior: 'smooth',
                            }),
                          );
                        } else {
                          setMessage(COMMENT_MESSAGES[state] ?? COMMENT_MESSAGES['slow-down']);
                        }
                        if (state === 'live' || state === 'posted') form.reset();
                      } catch {
                        setMessage({
                          text: 'That did not go through. Please try again.',
                          good: false,
                        });
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <input type="hidden" name="action" value="comment" />
                    <input type="hidden" name="photoId" value={photoId} />
                    <label htmlFor={`comment-${photoId}`} className="sr-only">
                      Add a comment
                    </label>
                    <input
                      id={`comment-${photoId}`}
                      name="text"
                      required
                      maxLength={MAX_COMMENT}
                      placeholder="Add a comment…"
                      autoComplete="off"
                      className={fieldClass('min-w-0 flex-1 rounded-full')}
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className={buttonClass('primary', 'sm', 'shrink-0 rounded-full')}
                    >
                      {busy ? 'Posting…' : 'Post'}
                    </button>
                  </form>
                ) : (
                  <p className="text-sm text-ink-soft">
                    To comment, choose your name first.{' '}
                    <Link href="/welcome?next=/photos" className="font-semibold text-primary">
                      Find my name
                    </Link>
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
