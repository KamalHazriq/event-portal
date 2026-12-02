/**
 * Puts a new event logo in every place the portal shows one, from the image
 * files you were given. Run it, look at the result, commit.
 *
 *   npx tsx scripts/brand-logo.ts --logo power-summit.png
 *   npx tsx scripts/brand-logo.ts --logo logo.png --logo-dark logo-white.png --icon mark.png
 *
 * --logo       The full logo, for light backgrounds. PNG, WebP or SVG, with a
 *              transparent background, ideally 2000 px wide or more.
 * --logo-dark  The same logo for dark backgrounds (usually white lettering).
 *              Without it, --logo is used on dark backgrounds too.
 * --mark       The logo's symbol alone, for light backgrounds: the header,
 *              the loading animation and the page change wipe.
 * --mark-dark  The same symbol for dark backgrounds. Without it, --mark.
 * --icon       A square mark for the phone home screen icon and the browser
 *              tab. Without it, the icons stay as they are.
 * --icon-bg    Background colour behind the iPhone icon, which cannot be
 *              see-through (default #ffffff).
 * --admin-icon Also make the Secretariat icons from --icon. Without it they
 *              stay as they are (the organiser's mark).
 * --icon-solid Put --icon-bg behind every icon, not only the iPhone one, so
 *              a light mark stays visible on any home screen.
 *
 * What it writes, in public/branding (the names config/event.json already
 * points at, so no settings change is needed):
 *   event-wordmark.webp, event-wordmark-on-dark.webp  the logo: phone header
 *       and banner, big screen, kiosk, name tags and QR assets.
 *   event-mark.webp, event-mark-on-dark.webp          the symbol on the
 *       attendee pages: header, loading animation and wipe. (The secretariat
 *       pages keep the organiser's mark, d-logo*.webp.)
 *   d-icon-32/192/512.png, d-icon-apple-180.png       the attendee app icon.
 *   d-icon-admin-*.png                                the Secretariat app icon
 *       with the blue "S" badge, only with --admin-icon (it keeps the
 *       organiser's mark otherwise).
 * The browser tab icon for old browsers (public/favicon.ico) is not changed.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import sharp from 'sharp';

const OUT = join(process.cwd(), 'public', 'branding');
const WORDMARK_WIDTH = 1000;
const BADGE_BLUE = '#1570EF';

const { values } = parseArgs({
  options: {
    logo: { type: 'string' },
    'logo-dark': { type: 'string' },
    icon: { type: 'string' },
    'icon-bg': { type: 'string', default: '#ffffff' },
    'icon-solid': { type: 'boolean', default: false },
    'admin-icon': { type: 'boolean', default: false },
    mark: { type: 'string' },
    'mark-dark': { type: 'string' },
  },
});

function need(path: string | undefined, what: string): string {
  if (!path) throw new Error(`Give ${what}.`);
  if (!existsSync(path)) throw new Error(`${what}: no file at ${path}`);
  return path;
}

/** The logo trimmed of empty edges and scaled to the width the pages expect. */
async function wordmark(source: string, file: string): Promise<void> {
  const trimmed = await sharp(source, { density: 300 }).trim().png().toBuffer();
  await sharp(trimmed)
    .resize({ width: WORDMARK_WIDTH, withoutEnlargement: false })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(join(OUT, file));
  const { width, height } = await sharp(join(OUT, file)).metadata();
  console.log(`  ${file}  ${width}x${height}`);
}

/** A square icon: the mark centred with a little room around it. */
async function square(source: string, size: number, background?: string): Promise<Buffer> {
  const inner = Math.round(size * 0.86);
  const mark = await sharp(source, { density: 300 })
    .trim()
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const base = sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: background ?? { r: 0, g: 0, b: 0, alpha: 0 },
    },
  });
  return base
    .composite([{ input: mark, gravity: 'center' }])
    .png()
    .toBuffer();
}

/** The Secretariat badge: a blue circle with a white ring and an "S", lower right. */
function badge(size: number): Buffer {
  const r = size * 0.225;
  const c = size - r - size * 0.03;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <circle cx="${c}" cy="${c}" r="${r + size * 0.02}" fill="#ffffff"/>
    <circle cx="${c}" cy="${c}" r="${r}" fill="${BADGE_BLUE}"/>
    <text x="${c}" y="${c + r * 0.45}" font-family="Arial, Helvetica, sans-serif" font-weight="700"
      font-size="${r * 1.3}" fill="#ffffff" text-anchor="middle">S</text>
  </svg>`;
  return Buffer.from(svg);
}

/** The symbol, trimmed, 400 px on its longest side. */
async function mark(source: string, file: string): Promise<void> {
  await sharp(source, { density: 300 })
    .trim()
    .resize(400, 400, { fit: 'inside' })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(join(OUT, file));
  const { width, height } = await sharp(join(OUT, file)).metadata();
  console.log(`  ${file}  ${width}x${height}`);
}

async function icons(
  source: string,
  background: string,
  solid: boolean,
  withAdmin: boolean,
): Promise<void> {
  const sets = [
    ['d-icon', false] as const,
    ...(withAdmin ? [['d-icon-admin', true] as const] : []),
  ];
  for (const [name, admin] of sets) {
    for (const size of [32, 192, 512]) {
      let png = await square(source, size, solid ? background : undefined);
      if (admin) {
        png = await sharp(png)
          .composite([{ input: badge(size) }])
          .png()
          .toBuffer();
      }
      await sharp(png).toFile(join(OUT, `${name}-${size}.png`));
      console.log(`  ${name}-${size}.png`);
    }
    let apple = await square(source, 180, background);
    if (admin) {
      apple = await sharp(apple)
        .composite([{ input: badge(180) }])
        .png()
        .toBuffer();
    }
    await sharp(apple)
      .flatten({ background })
      .toFile(join(OUT, `${name}-apple-180.png`));
    console.log(`  ${name}-apple-180.png`);
  }
}

async function main(): Promise<void> {
  if (!values.logo && !values.icon && !values.mark) {
    throw new Error('Nothing to do. Give --logo, --mark or --icon. See the top of this file.');
  }
  if (values.logo) {
    const light = need(values.logo, '--logo');
    const dark = values['logo-dark'] ? need(values['logo-dark'], '--logo-dark') : light;
    console.log('Logo:');
    await wordmark(light, 'event-wordmark.webp');
    await wordmark(dark, 'event-wordmark-on-dark.webp');
  }
  if (values.mark) {
    const light = need(values.mark, '--mark');
    const dark = values['mark-dark'] ? need(values['mark-dark'], '--mark-dark') : light;
    console.log('Symbol:');
    await mark(light, 'event-mark.webp');
    await mark(dark, 'event-mark-on-dark.webp');
  }
  if (values.icon) {
    console.log('App icons:');
    await icons(
      need(values.icon, '--icon'),
      values['icon-bg'] ?? '#ffffff',
      Boolean(values['icon-solid']),
      Boolean(values['admin-icon']),
    );
  }
  console.log('\nDone. Check the header, the big screen /screen/welcome and the home screen icon,');
  console.log('then commit public/branding.');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
