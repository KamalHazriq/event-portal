/* eslint-disable */
/**
 * Front-end audit: crawls every page as a guest, an attendee and a
 * Secretariat user, at 320 px, 375 px and 1280 px, in dark and light. For
 * each page it records the status, console errors, failed requests,
 * sideways scrolling and axe (WCAG 2.2 AA) problems, then clicks every
 * button that is not a submit button. Writes a JSON file.
 *
 * Run it ONLY against a local server on a throwaway sqlite file, never the
 * live site. See docs/FRONTEND-TEST-REPORT.md for the full recipe.
 *
 *   node scripts/frontend-audit.cjs audit.json
 *
 * CHROMIUM_PATH picks the browser (default: Playwright's own).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const BASE = 'http://localhost:3200';
const OUT = process.argv[2];
const results = [];

const SEEDS = {
  guest: ['/welcome', '/', '/me', '/admin/sign-in', '/kiosk', '/screen', '/screen/side', '/pass', '/guide'],
  attendee: ['/', '/agenda', '/agenda?day=mine', '/me', '/info', '/photos', '/leaderboard', '/resources', '/speakers', '/committees', '/door-gift', '/guide', '/poll', '/pass'],
  admin: ['/admin', '/admin/more', '/admin/day', '/admin/setup'],
};

function norm(u) {
  try {
    const url = new URL(u, BASE);
    if (url.origin !== BASE) return null;
    if (/\.(png|jpe?g|webp|pdf|xlsx|zip|csv|svg|ico|json|webmanifest)$/i.test(url.pathname)) return null;
    if (url.pathname.startsWith('/api') || url.pathname.startsWith('/files') || url.pathname.startsWith('/_next')) return null;
    url.hash = '';
    return url.pathname + url.search;
  } catch {
    return null;
  }
}
// Only a couple of each pattern, so the crawl stays finite.
const patternCount = {};
function pattern(p) {
  return p
    .replace(/\?.*/, (q) => (/(day|tab|view|group)=/.test(q) ? q : '?…'))
    .replace(/\/[0-9a-f-]{8,}|\/c\/[^/]+|\/attendees\/[^/?]+|\/feedback\/[^/?]+|\/qa\/[^/?]+|\/screen\/(?!side)[^/?]+/g, (m) => m.split('/').slice(0, -1).join('/') + '/:x');
}

async function setup(browser, role, width, theme) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 } });
  await ctx.addInitScript(() => {
    try { sessionStorage.setItem('ps-splash-seen', '1'); } catch {}
  });
  if (theme === 'light') await ctx.addCookies([{ name: 'ep_theme', value: 'light', url: BASE }]);
  const p = await ctx.newPage();
  if (role === 'attendee') {
    await p.goto(BASE + '/me');
    await p.getByLabel('Your staff number').fill('D10012');
    await p.getByRole('button', { name: 'Join' }).click();
    await p.getByText(/^You are in./).waitFor({ timeout: 10000 }).catch(() => {});
  }
  if (role === 'admin') {
    await p.goto(BASE + '/admin/sign-in');
    await p.locator('#operator').fill('audit');
    await p.locator('#pin').fill('246810');
    await p.locator('#pin').press('Enter');
    await p.waitForURL(/\/admin(?!\/sign-in)/, { timeout: 10000 }).catch(() => {});
  }
  return { ctx, p };
}

async function auditPage(p, path, tag, opts) {
  const errs = [];
  const fails = [];
  const onConsole = (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); };
  const onPageErr = (e) => errs.push('pageerror: ' + String(e).slice(0, 200));
  const onResp = (r) => {
    const u = r.url();
    if (r.status() >= 400 && u.startsWith(BASE) && !u.includes('/_next/static')) fails.push(r.status() + ' ' + u.replace(BASE, ''));
  };
  p.on('console', onConsole); p.on('pageerror', onPageErr); p.on('response', onResp);
  let status = 0;
  const row = { tag, path, errs, fails };
  try {
    const resp = await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 30000 });
    status = resp ? resp.status() : 0;
    await p.waitForTimeout(600);
    row.status = status;
    row.finalUrl = p.url().replace(BASE, '');
    row.overflow = await p.evaluate(() => {
      const w = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth <= w + 1) return null;
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.right > w + 1 && r.width > 0 && getComputedStyle(el).position !== 'fixed') {
          let anc = el.parentElement, clipped = false;
          while (anc) { const o = getComputedStyle(anc).overflowX; if (o === 'auto' || o === 'hidden' || o === 'scroll' || o === 'clip') { clipped = true; break; } anc = anc.parentElement; }
          if (!clipped) out.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + String(el.className).slice(0, 60) + ' right=' + Math.round(r.right));
        }
        if (out.length > 3) break;
      }
      return { scrollWidth: document.documentElement.scrollWidth, width: w, culprits: out };
    });
    if (opts.axe) {
      await p.addScriptTag({ content: AXE });
      row.axe = await p.evaluate(async () => {
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n')[1]) }));
      });
    }
    row.links = await p.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')));
  } catch (e) {
    row.crash = String(e).slice(0, 200);
  }
  p.off('console', onConsole); p.off('pageerror', onPageErr); p.off('response', onResp);
  return row;
}

async function clickAll(p, path, tag) {
  const out = { tag, path, clicked: 0, problems: [] };
  const errs = [];
  const onConsole = (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); };
  const onPageErr = (e) => errs.push('pageerror: ' + String(e).slice(0, 160));
  p.on('console', onConsole); p.on('pageerror', onPageErr);
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  try {
    await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 30000 });
    const count = await p.locator('button:not([type=submit]):visible, summary:visible, [role=tab]:visible').count();
    for (let i = 0; i < Math.min(count, 60); i++) {
      const loc = p.locator('button:not([type=submit]):visible, summary:visible, [role=tab]:visible').nth(i);
      let label = '';
      try {
        // A button inside a form with no type is a submit button: skip it.
        const info = await loc.evaluate((el) => ({
          label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 50),
          implicitSubmit: el.tagName === 'BUTTON' && !el.getAttribute('type') && !!el.closest('form'),
          disabled: el.disabled,
        }), { timeout: 2000 });
        label = info.label;
        if (info.implicitSubmit || info.disabled) continue;
        const before = p.url();
        const n0 = errs.length;
        await loc.click({ timeout: 3000 });
        await p.waitForTimeout(350);
        out.clicked++;
        if (errs.length > n0) out.problems.push({ button: label, errors: errs.slice(n0) });
        if (p.url() !== before) {
          await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 30000 });
        } else {
          await p.keyboard.press('Escape').catch(() => {});
        }
      } catch (e) {
        out.problems.push({ button: label, errors: ['click failed: ' + String(e).split('\n')[0].slice(0, 140)] });
        await p.goto(BASE + path, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
      }
    }
  } catch (e) {
    out.problems.push({ button: '(page)', errors: [String(e).slice(0, 160)] });
  }
  p.off('console', onConsole); p.off('pageerror', onPageErr);
  return out;
}

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const runs = [
    ['guest', 375, 'dark'],
    ['attendee', 375, 'dark'],
    ['admin', 1280, 'dark'],
  ];
  const visitedByRole = {};
  for (const [role, width, theme] of runs) {
    const { ctx, p } = await setup(browser, role, width, theme);
    const queue = [...SEEDS[role]];
    const seen = new Set();
    while (queue.length) {
      const path = queue.shift();
      if (seen.has(path)) continue;
      const pat = pattern(path);
      patternCount[role + pat] = (patternCount[role + pat] || 0) + 1;
      if (patternCount[role + pat] > 2 && pat !== path) continue;
      seen.add(path);
      const row = await auditPage(p, path, `${role}@${width}/${theme}`, { axe: true });
      results.push(row);
      process.stdout.write('.');
      if (role === 'guest') continue;
      for (const h of row.links || []) {
        const n = norm(h);
        if (!n || seen.has(n)) continue;
        if (role === 'attendee' && n.startsWith('/admin')) continue;
        if (role === 'admin' && !n.startsWith('/admin') && !n.startsWith('/screen') && !n.startsWith('/kiosk')) continue;
        if (/sign-out|logout|leave/.test(n)) continue;
        queue.push(n);
      }
      if (seen.size > 160) break;
    }
    visitedByRole[role] = [...seen];
    await ctx.close();
  }
  // Same pages again at 320 px and in light mode (no axe, just layout and errors).
  for (const [role, width, theme] of [['attendee', 320, 'dark'], ['attendee', 375, 'light'], ['admin', 320, 'light'], ['admin', 1280, 'light']]) {
    const { ctx, p } = await setup(browser, role, width, theme);
    for (const path of visitedByRole[role]) {
      const row = await auditPage(p, path, `${role}@${width}/${theme}`, { axe: theme === 'light' });
      delete row.links;
      results.push(row);
      process.stdout.write(',');
    }
    await ctx.close();
  }
  // Click every button on every page.
  const clicks = [];
  for (const [role, width] of [['attendee', 375], ['admin', 1280]]) {
    const { ctx, p } = await setup(browser, role, width, 'dark');
    for (const path of visitedByRole[role]) {
      clicks.push(await clickAll(p, path, `${role}@${width}`));
      process.stdout.write('*');
    }
    await ctx.close();
  }
  for (const r of results) delete r.links;
  fs.writeFileSync(OUT, JSON.stringify({ results, clicks, visitedByRole }, null, 1));
  await browser.close();
  console.log('\ndone', results.length, clicks.length);
})();
