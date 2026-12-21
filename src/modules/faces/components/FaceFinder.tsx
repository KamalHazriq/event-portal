'use client';

import { useRef, useState } from 'react';

import { LoadedImg } from '@/components/LoadedImg';
import { buttonClass, cardClass } from '@/components/ui/classes';
import { PhotoOpen } from '@/modules/photos/components/PhotoOpen';

import { findFaces, loadFaceModel, pictureFrom, withBorder } from '../model';

type Found = { id: string; caption: string; by: string; sure: boolean };

type State =
  | { step: 'start' }
  | { step: 'working'; text: string }
  | { step: 'done'; photos: Found[]; read: number; total: number }
  | { step: 'problem'; text: string };

/**
 * "Find photos of me": a selfie, read on the phone, then the photos with
 * that face. The selfie never leaves the phone; only the face's numbers are
 * sent, and the portal keeps nothing from the search.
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
      setState({ step: 'working', text: 'Getting the face reader ready…' });
      await loadFaceModel('tiny');
      setState({ step: 'working', text: 'Looking for your face…' });
      const picture = await pictureFrom(file, 1024);
      let faces = await findFaces(picture, 'tiny');
      // A very close selfie: try again with room round the face.
      if (!faces.length) faces = await findFaces(withBorder(picture), 'tiny');
      const mine = faces[0];
      if (!mine) {
        setState({
          step: 'problem',
          text: 'No face found. Try again in good light, looking at the camera, with your face filling most of the picture.',
        });
        return;
      }
      setState({ step: 'working', text: 'Searching the photo wall…' });
      const response = await fetch('/api/faces/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ descriptor: mine.descriptor }),
      });
      if (response.status === 429) {
        setState({ step: 'problem', text: 'Too many searches. Wait a few minutes and try again.' });
        return;
      }
      const body = (await response.json()) as {
        ok: boolean;
        photos?: Found[];
        read?: number;
        total?: number;
      };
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
          <li>Take a selfie. Your phone reads your face and turns it into numbers.</li>
          <li>Only those numbers are sent, to compare with the faces in the wall photos.</li>
          <li>Your selfie stays on your phone. Nothing from your search is saved.</li>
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
                alt="Your selfie, on this phone only"
                className="size-16 shrink-0 rounded-full object-cover"
              />
            ) : null}
            <p
              className={`text-sm font-semibold ${state.step === 'problem' ? 'text-warning' : 'text-ink'}`}
            >
              {state.step === 'working'
                ? state.text
                : state.step === 'problem'
                  ? state.text
                  : foundText(sure.length, maybe.length, state.read, state.total)}
            </p>
          </div>
        ) : null}

        {sure.length ? <Results title="Photos of you" photos={sure} /> : null}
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
