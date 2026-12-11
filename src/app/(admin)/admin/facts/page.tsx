import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { buttonClass, cardClass, fieldClass } from '@/components/ui/classes';
import { getData } from '@/data';
import { PhotoField } from '@/modules/loop/components/PhotoField';
import { requireAdmin } from '@/lib/admin-guard';
import { resetFacts, saveFacts } from '@/modules/trivia/actions';
import {
  FACT_PHOTOS,
  FACTS,
  FACTS_KEY,
  MAX_FACT_TEXT,
  MAX_FACT_TOPIC,
  parseFacts,
} from '@/modules/trivia/facts';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Did you know' };

const BLANK_ROWS = 3;

const photoName = (path: string) =>
  path
    .replace(/^\/trivia\//, '')
    .replace(/\.\w+$/, '')
    .replaceAll('-', ' ');

export default async function FactsAdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin('/admin/facts');
  const params = await searchParams;
  const saved = parseFacts(await getData().settings.get(FACTS_KEY));
  const facts = saved ?? FACTS;
  const rows = [...facts, ...Array.from({ length: BLANK_ROWS }, () => null)];

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Did you know">
        The facts on the attendee Home page, one at a time, changing every five minutes. Edit the
        words, pick or upload a photo, tick Remove to drop one, or fill a blank row at the end to
        add one. Then press Save.
      </AdminPageHeader>

      {params.saved ? (
        <p
          role="status"
          className="rounded-lg border border-success bg-success/10 p-3 font-semibold text-ink"
        >
          {params.saved === 'reset' ? 'Back to the built-in facts.' : 'Saved. Home shows them now.'}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-soft">
          {facts.length} facts{saved ? ', edited by the secretariat' : ', the built-in list'}.
        </p>
        {/* A file download, so a plain link: next/link would try to navigate. */}
        <a href="/api/trivia/export" download className={buttonClass('secondary', 'sm')}>
          Download as Excel
        </a>
      </div>

      <form action={saveFacts} className="space-y-3">
        <ol className="space-y-3">
          {rows.map((f, i) => (
            <li key={i} className={cardClass('grid gap-3 sm:grid-cols-[7rem_1fr]')}>
              <div className="flex items-start gap-3 sm:block">
                {f?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={f.image}
                    alt=""
                    className="aspect-[4/3] w-24 rounded-lg object-cover sm:w-28"
                  />
                ) : (
                  <span className="grid aspect-[4/3] w-24 place-items-center rounded-lg bg-muted text-xs text-ink-soft sm:w-28">
                    {f ? 'No photo' : 'New fact'}
                  </span>
                )}
              </div>
              <div className="min-w-0 space-y-2">
                <div className="grid gap-2 sm:grid-cols-[12rem_1fr]">
                  <label className="text-sm font-semibold text-ink">
                    Topic
                    <input
                      name="topic"
                      defaultValue={f?.topic ?? ''}
                      maxLength={MAX_FACT_TOPIC}
                      placeholder="For example, Grid"
                      className={fieldClass('mt-1 block w-full font-normal')}
                    />
                  </label>
                  <label className="text-sm font-semibold text-ink">
                    Photo
                    <select
                      name="image"
                      defaultValue={f?.image ?? ''}
                      className={fieldClass('mt-1 block w-full font-normal')}
                    >
                      <option value="">No photo</option>
                      {f?.image && !FACT_PHOTOS.includes(f.image) ? (
                        <option value={f.image}>Uploaded photo</option>
                      ) : null}
                      {FACT_PHOTOS.map((p) => (
                        <option key={p} value={p}>
                          {photoName(p)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <PhotoField label="Or upload a photo" />
                <label className="block text-sm font-semibold text-ink">
                  Fact {i + 1}
                  <textarea
                    name="text"
                    aria-label={`Fact ${i + 1}`}
                    defaultValue={f?.text ?? ''}
                    maxLength={MAX_FACT_TEXT}
                    rows={2}
                    className={fieldClass('mt-1 block w-full font-normal')}
                  />
                </label>
                {f ? (
                  <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
                    <input type="checkbox" name="remove" value={i} className="size-5" />
                    Remove
                  </label>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
        <div className="sticky bottom-3 z-10">
          <button type="submit" className={buttonClass('primary', 'lg', 'shadow-lg')}>
            Save the facts
          </button>
        </div>
      </form>

      {saved ? (
        <form action={resetFacts}>
          <button type="submit" className={buttonClass('secondary', 'md')}>
            Use the built-in facts again
          </button>
        </form>
      ) : null}
    </div>
  );
}
