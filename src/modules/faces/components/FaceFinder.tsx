'use client';

import { useRef, useState, type ReactNode } from 'react';

import { LoadedImg } from '@/components/LoadedImg';
import { ProgressBar } from '@/components/ProgressBar';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { PhotoOpen } from '@/modules/photos/components/PhotoOpen';

import { readLines } from '../lines';
import { pictureFrom, toJpeg } from '../picture';
import { SaveMyPhotos } from './SaveMyPhotos';

type Found = { id: string; caption: string; by: string; sure: boolean };

/** "Might be you" photos shown before "Show more". */
const MAYBE_FIRST = 12;

type State =
  | { step: 'start' }
  | { step: 'working'; text: string; percent: number }
  | { step: 'done'; photos: Found[]; read: number; total: number }
  | { step: 'problem'; text: string };

type Answer = {
  ok?: boolean;
  state?: string;
  photos?: Found[];
  read?: number;
  total?: number;
};
type Line = Answer & { step?: string; ahead?: number };

/** Where the bar stands and what it says, for each step the server reports. */
function progressOf(line: Line): { text: string; percent: number } | null {
  if (line.step === 'queue') {
    const n = line.ahead ?? 0;
    return n > 0
      ? { text: `Waiting your turn: ${n} ahead of you`, percent: 25 }
      : { text: 'Starting…', percent: 25 };
  }
  if (line.step === 'find') return { text: 'Looking for your face…', percent: 45 };
  if (line.step === 'read') return { text: 'Reading your face…', percent: 70 };
  if (line.step === 'compare') return { text: 'Searching the photo wall…', percent: 90 };
  return null;
}

/**
 * "Find photos of me": a selfie, sent to the portal and read there, then the
 * photos with that face. The portal keeps nothing from the search: the
 * selfie is only held in memory while it is read.
 */
export function FaceFinder() {
  const [agreed, setAgreed] = useState(false);
  const [state, setState] = useState<State>({ step: 'start' });
  const [preview, setPreview] = useState<string | null>(null);
  /** Photos the person said are them, in the order they were picked. */
  const [mine, setMine] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  /** Counts the searches, so each one starts a new Save all. */
  const [searchNo, setSearchNo] = useState(0);
  const maybeSection = useRef<HTMLElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);

  async function search(file: File | undefined) {
    if (!file) return;
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    try {
      setState({ step: 'working', text: 'Sending your selfie…', percent: 10 });
      const picture = await toJpeg(await pictureFrom(file, 1600));
      const form = new FormData();
      form.append('selfie', picture, 'selfie.jpg');
      const response = await fetch('/api/faces/search', { method: 'POST', body: form });
      if (response.status === 429) {
        setState({ step: 'problem', text: 'Too many searches. Wait a few minutes and try again.' });
        return;
      }
      const body = await readLines<Line>(response, (line) => {
        const progress = progressOf(line);
        if (progress) setState({ step: 'working', ...progress });
      });
      if (body.state === 'busy') {
        setState({
          step: 'problem',
          text: 'Many people are searching right now. Try again in a minute.',
        });
        return;
      }
      if (body.state === 'no-face') {
        setState({
          step: 'problem',
          text: 'No face found. Try again in good light, looking at the camera, with your face filling most of the picture.',
        });
        return;
      }
      if (body.state === 'not-ready') {
        setState({ step: 'problem', text: 'Face search is not ready yet. Try again later.' });
        return;
      }
      if (!body.ok || !body.photos) throw new Error('search failed');
      setMine([]);
      setShowAll(false);
      setSearchNo((n) => n + 1);
      setState({ step: 'done', photos: body.photos, read: body.read ?? 0, total: body.total ?? 0 });
    } catch {
      setState({
        step: 'problem',
        text: 'The search did not work. Check your signal and try again.',
      });
    }
  }

  const busy = state.step === 'working';
  const found = state.step === 'done' ? state.photos : [];
  // Photos the person picked go last, so the ones above keep their place.
  const picked = mine.flatMap((id) => found.filter((p) => p.id === id));
  const sure = [...found.filter((p) => p.sure), ...picked];
  const maybe = found.filter((p) => !p.sure && !mine.includes(p.id));
  const shown = showAll ? maybe : maybe.slice(0, MAYBE_FIRST);

  /** Moves a photo to "Photos of you"; the next one takes its place and the focus. */
  function pick(id: string, index: number) {
    setMine((now) => [...now, id]);
    requestAnimationFrame(() => {
      const buttons = maybeSection.current?.querySelectorAll<HTMLElement>('[data-pick]');
      buttons?.[Math.min(index, buttons.length - 1)]?.focus();
    });
  }

  return (
    <div className="space-y-5">
      <section className={cardClass('space-y-3 p-4')} aria-labelledby="how">
        <h2 id="how" className="text-lg font-bold text-ink">
          How it works
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
          <li>
            Take a selfie. The portal turns your face into numbers and compares them with the faces
            in the wall photos.
          </li>
          <li>This is a test feature. It can miss photos of you or show someone else.</li>
          <li>
            It uses AuraFace, an open-source model on the portal&rsquo;s own server. Your selfie is
            not sent to any outside AI service.
          </li>
          <li>Your selfie is not saved. It is only used for this search.</li>
          <li>
            Faces in the wall photos are stored as numbers, only for this search. The secretariat
            can delete them at any time.
          </li>
        </ul>
        <label className="flex items-start gap-3 text-sm font-semibold text-ink">
          <input
            type="checkbox"
            className="mt-0.5 size-5 shrink-0"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          I agree to use my face to search the photo wall.
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass('primary')}
            disabled={!agreed || busy}
            onClick={() => camera.current?.click()}
          >
            Take a selfie
          </button>
          <button
            type="button"
            className={buttonClass('secondary')}
            disabled={!agreed || busy}
            onClick={() => library.current?.click()}
          >
            Choose a photo of me
          </button>
        </div>
        <input
          ref={camera}
          type="file"
          accept="image/*"
          capture="user"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void search(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={library}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void search(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </section>

      <div aria-live="polite" className="space-y-4">
        {state.step === 'working' || state.step === 'problem' || state.step === 'done' ? (
          <div className="flex items-center gap-3">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview}
                alt="Your selfie"
                className="size-16 shrink-0 rounded-full object-cover"
              />
            ) : null}
            <div className="min-w-0 grow space-y-2">
              <p
                className={`text-sm font-semibold ${state.step === 'problem' ? 'text-warning' : 'text-ink'}`}
              >
                {state.step === 'done'
                  ? foundText(sure.length, maybe.length, state.read, state.total)
                  : state.text}
              </p>
              {state.step === 'working' ? (
                <ProgressBar label="Search progress" percent={state.percent} />
              ) : null}
            </div>
          </div>
        ) : null}

        {sure.length ? (
          <>
            <SaveMyPhotos key={searchNo} ids={sure.map((p) => p.id)} />
            <Results
              title="Photos of you"
              photos={sure}
              action={(p) =>
                mine.includes(p.id) ? (
                  <button
                    type="button"
                    className={buttonClass('secondary', 'sm', 'w-full')}
                    onClick={() => setMine((now) => now.filter((id) => id !== p.id))}
                  >
                    Not me
                  </button>
                ) : null
              }
            />
          </>
        ) : null}
        {maybe.length ? (
          <section ref={maybeSection} className="space-y-3">
            <Results
              title={`Might be you (${maybe.length})`}
              note={
                maybe.length > MAYBE_FIRST
                  ? 'Closest first. Many here? Try a brighter selfie, looking straight at the camera.'
                  : 'Closest first.'
              }
              photos={shown}
              action={(p, i) => (
                <button
                  type="button"
                  data-pick
                  className={buttonClass('secondary', 'sm', 'w-full')}
                  onClick={() => pick(p.id, i)}
                >
                  This is me
                </button>
              )}
            />
            {shown.length < maybe.length ? (
              <button
                type="button"
                className={buttonClass('secondary')}
                onClick={() => setShowAll(true)}
              >
                Show {maybe.length - shown.length} more
              </button>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}

const photos = (n: number) => `${n} ${n === 1 ? 'photo' : 'photos'}`;

function foundText(sure: number, maybe: number, read: number, total: number): string {
  if (sure === 0 && maybe === 0 && read === 0) {
    return 'The photos have not been read for faces yet. Try again later.';
  }
  if (sure === 0 && maybe === 0 && read < total) {
    return `No match yet. Only ${read} of ${total} photos have been read for faces so far; try again later.`;
  }
  if (sure === 0 && maybe === 0) {
    return 'No photos with your face yet. Try another selfie, or check back after more photos are shared.';
  }
  if (sure === 0) return `${photos(maybe)} might be you.`;
  return `Found you in ${photos(sure)}${maybe ? `, and ${maybe} more that might be you` : ''}.`;
}

function Results({
  title,
  note,
  photos,
  action,
}: {
  title: string;
  note?: string;
  photos: Found[];
  /** A button under a photo. */
  action?: (photo: Found, index: number) => ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      {note ? <p className="text-sm text-ink-soft">{note}</p> : null}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((p, i) => (
          <li
            key={p.id}
            className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface"
          >
            <PhotoOpen photoId={p.id} caption={p.caption} by={p.by || undefined}>
              <LoadedImg
                src={`/api/photos/${p.id}?size=thumb`}
                alt={p.caption || 'A photo from the event'}
                loading="lazy"
                className="aspect-[4/3] h-auto w-full object-cover"
              />
            </PhotoOpen>
            {p.caption ? <p className="line-clamp-2 p-2 text-sm text-ink">{p.caption}</p> : null}
            {action?.(p, i) ? <div className="mt-auto p-2">{action(p, i)}</div> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
