'use client';

import { useRef, useState } from 'react';

import { LoadedImg } from '@/components/LoadedImg';
import { ProgressBar } from '@/components/ProgressBar';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { PhotoOpen } from '@/modules/photos/components/PhotoOpen';

import { pictureFrom, toJpeg } from '../picture';
import { SaveMyPhotos } from './SaveMyPhotos';

type Found = { id: string; caption: string; by: string; sure: boolean };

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

/** Reads the answer line by line; the last line is the result. */
async function readAnswer(response: Response, onLine: (line: Line) => void): Promise<Answer> {
  if (!(response.headers.get('content-type') ?? '').includes('ndjson') || !response.body) {
    return (await response.json()) as Answer;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    rest += decoder.decode(value, { stream: !done });
    const lines = rest.split('\n');
    rest = lines.pop() ?? '';
    for (const text of lines) {
      if (!text) continue;
      const line = JSON.parse(text) as Line;
      if (line.step === 'done') return line;
      onLine(line);
    }
    if (done) throw new Error('the answer stopped early');
  }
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
      const body = await readAnswer(response, (line) => {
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
      setState({ step: 'done', photos: body.photos, read: body.read ?? 0, total: body.total ?? 0 });
    } catch {
      setState({
        step: 'problem',
        text: 'The search did not work. Check your signal and try again.',
      });
    }
  }

  const busy = state.step === 'working';
  const sure = state.step === 'done' ? state.photos.filter((p) => p.sure) : [];
  const maybe = state.step === 'done' ? state.photos.filter((p) => !p.sure) : [];

  return (
    <div className="space-y-5">
      <section className={cardClass('space-y-3 p-4')} aria-labelledby="how">
        <h2 id="how" className="text-lg font-bold text-ink">
          How it works
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
          <li>Take a selfie. The portal reads your face and turns it into numbers.</li>
          <li>Those numbers are compared with the faces in the wall photos.</li>
          <li>Your selfie is not saved, and nothing from your search is kept.</li>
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
            <SaveMyPhotos key={sure.map((p) => p.id).join()} ids={sure.map((p) => p.id)} />
            <Results title="Photos of you" photos={sure} />
          </>
        ) : null}
        {maybe.length ? <Results title="Might be you" photos={maybe} /> : null}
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

function Results({ title, photos }: { title: string; photos: Found[] }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((p) => (
          <li key={p.id} className="overflow-hidden rounded-lg border border-line bg-surface">
            <PhotoOpen photoId={p.id} caption={p.caption} by={p.by || undefined}>
              <LoadedImg
                src={`/api/photos/${p.id}?size=thumb`}
                alt={p.caption || 'A photo from the event'}
                loading="lazy"
                className="aspect-[4/3] h-auto w-full object-cover"
              />
            </PhotoOpen>
            {p.caption ? <p className="line-clamp-2 p-2 text-sm text-ink">{p.caption}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
