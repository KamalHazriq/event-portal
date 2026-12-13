'use client';

import { useRef } from 'react';

type Props = {
  name: string;
  title: string;
  organisation: string;
  bio: string;
  photo: string | null;
};

/**
 * "View profile" on a speaker card: the full bio in a dialog. The browser's
 * own modal dialog keeps focus inside, closes on Escape and gives focus back
 * to the button afterwards.
 */
export function SpeakerProfile({ name, title, organisation, bio, photo }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        aria-label={`View profile: ${name}`}
        onClick={() => dialog.current?.showModal()}
        className="min-h-11 rounded-md px-2 text-sm font-semibold text-primary underline"
      >
        View profile
      </button>
      <dialog
        ref={dialog}
        aria-label={`About ${name}`}
        onClick={(e) => {
          // A tap on the dimmed backdrop closes it.
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="speaker-dialog m-auto text-left w-[min(92vw,34rem)] max-h-[85svh] rounded-2xl border border-line bg-surface p-0 text-ink shadow-xl"
      >
        <div className="flex items-start gap-3 border-b border-line p-4">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- already shrunk on upload
            <img
              src={photo}
              alt=""
              width={56}
              height={56}
              className="size-14 shrink-0 rounded-full border-2 border-[#E2A93B] bg-[#0B1F45] object-cover object-top"
            />
          ) : null}
          <div className="min-w-0 grow">
            <p className="text-lg font-bold leading-snug">{name}</p>
            {title ? <p className="text-sm text-ink-soft">{title}</p> : null}
            {organisation ? <p className="text-sm text-ink-soft">{organisation}</p> : null}
          </div>
          <form method="dialog">
            <button
              type="submit"
              aria-label="Close"
              className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-xl leading-none hover:border-primary"
            >
              ×
            </button>
          </form>
        </div>
        <p className="whitespace-pre-line p-4 text-sm leading-relaxed">{bio}</p>
      </dialog>
    </>
  );
}
