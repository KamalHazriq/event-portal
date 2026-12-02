/**
 * Load test for the social side of the portal: page views, photo uploads,
 * photo likes, talk comments and reactions, with the stored numbers checked
 * afterwards. The poll and Q&A load test is scripts/load-test.ts.
 *
 * LOCAL ONLY. It refuses any address that is not this computer, and any
 * database that is not a local SQLite file, so it can never write to the
 * live portal or to Neon. It never reads .env.local.
 *
 * Run a local portal first, on a fresh SQLite database:
 *
 *   export DATABASE_URL=file:./prisma/load.db DATABASE_URL_UNPOOLED=file:./prisma/load.db DATA_ADAPTER=sqlite
 *   rm -f prisma/load.db && npx prisma db push && npm run db:seed
 *   npm run build
 *   ALLOW_TIME_OVERRIDE=true PHOTO_STORAGE=database EVENT_PASS= npx next start -p 3400
 *
 * Then, in a second terminal with the same three variables exported:
 *
 *   npm run load:social -- http://127.0.0.1:3400
 *   npm run load:social -- http://127.0.0.1:3400 burst
 *
 * "paced" (the default) is a realistic minute of a talk: every phone opens
 * the photo wall, taps 10 reactions a second apart, likes 5 photos, the
 * named phones comment once, 20 phones share a photo, and the big screen
 * refreshes every 4 seconds. "burst" sends everything at the same instant,
 * as a stress test. A photo to upload can be given with LOAD_PHOTO and
 * LOAD_THUMB (JPEG files); the default is a demo photo.
 *
 * It switches photo approval off on that local database so the uploads go
 * straight onto the wall, and links its own pretend phones to the first 100
 * people on the list. Throw the database away afterwards.
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getData } from '../src/data/index';
import { getEventConfig } from '../src/lib/config';
import { buildAgenda } from '../src/modules/schedule/logic';

const BASE = (process.argv[2] ?? 'http://127.0.0.1:3400').replace(/\/$/, '');
const MODE = process.argv[3] === 'burst' ? 'burst' : 'paced';
const EXTRA_PHONES = 50; // phones with no name: reactions, likes and page views only

/* ---------------- safety ---------------- */

if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) {
  throw new Error(`Local portals only (http://127.0.0.1:<port>). Refused: ${BASE}`);
}
if ((process.env.DATA_ADAPTER ?? 'sqlite') !== 'sqlite') {
  throw new Error('DATA_ADAPTER must be sqlite. This test never touches Postgres or Neon.');
}
if (!(process.env.DATABASE_URL ?? '').startsWith('file:')) {
  throw new Error('DATABASE_URL must be a local SQLite file, e.g. file:./prisma/load.db');
}

/* ---------------- helpers ---------------- */

type Row = { ms: number; ok: boolean; why: string };
const results = new Map<string, Row[]>();

async function timed(label: string, send: () => Promise<Response>): Promise<void> {
  const started = performance.now();
  let ok = false;
  let why = '';
  try {
    const response = await send();
    await response.arrayBuffer();
    ok = response.status < 400;
    why = ok ? '' : String(response.status);
  } catch (error) {
    // No answer at all (ECONNRESET). With "burst", about 3,300 connections
    // open at once against one local server, more than it queues (about
    // 500), so some are turned away before the portal sees them. The live
    // site sits behind Google's front end, which queues them instead. What
    // matters is that every accepted action is stored exactly once (below).
    why = String((error as { cause?: { code?: string } }).cause?.code ?? error);
  }
  const rows = results.get(label) ?? [];
  rows.push({ ms: performance.now() - started, ok, why });
  results.set(label, rows);
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const newDevice = () => randomBytes(16).toString('base64url');
const as = (device: string, extra: Record<string, string> = {}) => ({
  cookie: `ep_device=${device}`,
  ...extra,
});

const photoFile = process.env.LOAD_PHOTO ?? join('scripts', 'demo-photos', 'demo-2.jpg');
const thumbFile = process.env.LOAD_THUMB ?? join('scripts', 'demo-photos', 'demo-2-thumb.jpg');
const IMAGE = readFileSync(photoFile);
const THUMB = readFileSync(thumbFile);

/* ---------------- the actions a phone takes ---------------- */

function uploadPhoto(device: string, i: number): Promise<void> {
  return timed('photo upload', () => {
    const form = new FormData();
    form.append('image', new Blob([IMAGE], { type: 'image/jpeg' }), 'photo.jpg');
    form.append('thumbnail', new Blob([THUMB], { type: 'image/jpeg' }), 'thumb.jpg');
    form.append('caption', `Load test photo ${i}`);
    return fetch(`${BASE}/api/photos`, {
      method: 'POST',
      body: form,
      // Each pretend phone on its own address, as real phones are.
      headers: as(device, {
        accept: 'application/json',
        'x-forwarded-for': `10.9.${i >> 8}.${i & 255}`,
      }),
    });
  });
}

function comment(device: string, sessionId: string, now: string, i: number): Promise<void> {
  return timed('comment', () => {
    const form = new FormData();
    form.append('sessionId', sessionId);
    form.append('now', now);
    form.append('text', `Load test comment ${i}`);
    return fetch(`${BASE}/api/comments`, {
      method: 'POST',
      body: form,
      headers: as(device),
      redirect: 'manual',
    });
  });
}

function react(device: string, sessionId: string, now: string, k: number): Promise<void> {
  return timed('reaction', () =>
    fetch(`${BASE}/api/react`, {
      method: 'POST',
      headers: as(device, { 'content-type': 'application/json' }),
      body: JSON.stringify({ sessionId, kind: k % 2 ? 'clap' : 'fire', now }),
    }),
  );
}

function like(device: string, photoId: string): Promise<void> {
  return timed('photo like', () => {
    const form = new FormData();
    form.append('photoId', photoId);
    form.append('action', 'like');
    return fetch(`${BASE}/api/photos/social`, {
      method: 'POST',
      body: form,
      headers: as(device, { accept: 'application/json' }),
    });
  });
}

const page = (device: string, path: string) =>
  timed(`page ${path}`, () => fetch(`${BASE}${path}`, { headers: as(device), redirect: 'manual' }));

/* ---------------- the run ---------------- */

async function main(): Promise<void> {
  const data = getData();
  const config = getEventConfig();

  // A talk to react and comment on, with the clock set 10 minutes into it.
  const sessions = [...buildAgenda(config).byId.values()];
  const talk = sessions.find((s) => s.type === 'talk') ?? sessions[0];
  if (!talk) throw new Error('The agenda has no sessions.');
  const minutes = talk.startMinutes + 10;
  const now = `${talk.date}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

  await data.settings.set('photos.moderation', 'off');
  const people = (await data.attendees.list()).slice(0, 100);
  if (people.length === 0) throw new Error('No attendees. Run npm run db:seed first.');
  const named = people.map((person) => ({ person, device: newDevice() }));
  for (const n of named) await data.players.link(n.device, n.person.id);
  const phones = [
    ...named.map((n) => n.device),
    ...Array.from({ length: EXTRA_PHONES }, newDevice),
  ];

  // A few photos to like from the start.
  for (let i = 0; i < 5; i += 1) await uploadPhoto(named[i]!.device, i);
  results.delete('photo upload');
  const toLike = (await data.photos.list('approved')).slice(0, 5);

  const before = {
    photos: (await data.photos.list()).length,
    comments: (await data.comments.listBySession(talk.id)).length,
    reactions: Object.values(await data.reactions.totals(talk.id)).reduce((a, b) => a + b, 0),
    likes: new Map(await data.photos.likeCounts()),
  };

  console.log(
    `${MODE}: ${phones.length} phones (${named.length} with a name) on ${talk.id} at ${now}, against ${BASE}`,
  );
  const started = performance.now();

  if (MODE === 'burst') {
    await Promise.all([
      ...phones.flatMap((d) =>
        ['/', '/agenda', '/photos', '/leaderboard', '/me'].map((p) => page(d, p)),
      ),
      ...named.slice(0, 40).map(({ device }, i) => uploadPhoto(device, 100 + i)),
      ...named.map(({ device }, i) => comment(device, talk.id, now, i)),
      ...phones.flatMap((d) => Array.from({ length: 10 }, (_, k) => react(d, talk.id, now, k))),
      ...phones.flatMap((d) => toLike.map((photo) => like(d, photo.id))),
      ...Array.from({ length: 30 }, () => page(newDevice(), '/screen/photos')),
    ]);
  } else {
    let screenOn = true;
    const screen = (async () => {
      while (screenOn) {
        await page(newDevice(), '/screen/photos');
        await sleep(4000);
      }
    })();
    await Promise.all(
      phones.map(async (device, i) => {
        await sleep(Math.random() * 50_000);
        await page(device, '/photos');
        for (let k = 0; k < 10; k += 1) {
          await react(device, talk.id, now, k);
          await sleep(1000);
        }
        for (const photo of toLike) await like(device, photo.id);
        if (i < named.length) await comment(device, talk.id, now, i);
        if (i < 20) await uploadPhoto(device, 100 + i);
        await page(device, '/photos');
      }),
    );
    screenOn = false;
    await screen;
  }

  console.log(`done in ${((performance.now() - started) / 1000).toFixed(1)} s\n`);
  console.log('what                    count  failed   p50 ms   p95 ms   max ms  why');
  let failures = 0;
  for (const [label, rows] of results) {
    const ms = rows.map((r) => r.ms);
    const bad = rows.filter((r) => !r.ok);
    failures += bad.length;
    console.log(
      `${label.padEnd(22)} ${String(rows.length).padStart(6)} ${String(bad.length).padStart(7)} ${percentile(ms, 50).toFixed(0).padStart(8)} ${percentile(ms, 95).toFixed(0).padStart(8)} ${Math.max(
        ...ms,
      )
        .toFixed(0)
        .padStart(8)}  ${[...new Set(bad.map((b) => b.why))].join(', ')}`,
    );
  }

  // Are the stored numbers exact? Each accepted action must be stored once.
  const accepted = (label: string) => (results.get(label) ?? []).filter((r) => r.ok).length;
  const after = {
    photos: (await data.photos.list()).length,
    comments: (await data.comments.listBySession(talk.id)).length,
    reactions: Object.values(await data.reactions.totals(talk.id)).reduce((a, b) => a + b, 0),
    likes: await data.photos.likeCounts(),
  };
  const likesAdded = toLike.reduce(
    (sum, p) => sum + (after.likes.get(p.id) ?? 0) - (before.likes.get(p.id) ?? 0),
    0,
  );
  const checks: [string, number, number][] = [
    ['photos stored', after.photos - before.photos, accepted('photo upload')],
    ['comments stored', after.comments - before.comments, accepted('comment')],
    ['reactions stored', after.reactions - before.reactions, accepted('reaction')],
    ['likes stored', likesAdded, accepted('photo like')],
  ];
  console.log('');
  let wrong = 0;
  for (const [what, stored, expected] of checks) {
    const same = stored === expected;
    if (!same) wrong += 1;
    console.log(`${same ? 'OK   ' : 'WRONG'} ${what}: ${stored} (accepted ${expected})`);
  }
  console.log(`\n${failures} failed requests, ${wrong} wrong totals.`);
  process.exit(wrong > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
