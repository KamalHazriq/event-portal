/* eslint-disable */
/**
 * Front-end audit, part 2: presses every SUBMIT button on every page.
 * scripts/frontend-audit.cjs clicks every other button; this one fills each
 * form with test values (text, numbers, dates, a small image or PDF for file
 * inputs) and sends it, accepting every "Are you sure?" dialog.
 *
 * Two passes: first everything except destructive buttons (clear, delete,
 * remove, reset, end, turn off...), then only the destructive ones, so a
 * wipe does not hide problems on later pages. Sign out is pressed last.
 *
 * DESTRUCTIVE: run it ONLY against a local server on a throwaway sqlite
 * file, never the live site. See docs/FRONTEND-TEST-REPORT.md.
 *
 *   node scripts/frontend-submit-audit.cjs pages.json out.json files-dir
 *
 * pages.json is the output of frontend-audit.cjs (its visitedByRole list).
 * files-dir holds test.png and test.pdf. CHROMIUM_PATH picks the browser.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = 'http://localhost:3200';
const [, , PAGES, OUT, FILES] = process.argv;
const visited = JSON.parse(fs.readFileSync(PAGES, 'utf8')).visitedByRole;
const DESTRUCTIVE = /clear|delete|remove|reset|wipe|erase|\bend\b|stop|close|turn off|switch off|undo|cancel|archive|start again|refund|take back|reject|hide/i;
const SIGN_OUT = /sign out|log out|leave this device|forget me/i;
const ERROR_TEXT = /went wrong|not saved|could not|couldn't|failed|error|try again|invalid|too many/i;
const SUBMITS = 'button[type=submit]:visible, form button:not([type]):visible, input[type=submit]:visible';

async function login(ctx, role) {
  const p = await ctx.newPage();
  if (role === 'attendee') {
    await p.goto(BASE + '/me');
    await p.getByLabel('Your staff number').fill('D10012');
    await p.getByRole('button', { name: 'Join' }).click();
    await p.getByText(/^You are in./).waitFor({ timeout: 10000 }).catch(() => {});
  } else {
    await p.goto(BASE + '/admin/sign-in');
    await p.locator('#operator').fill('audit');
    await p.locator('#pin').fill('246810');
    await p.locator('#pin').press('Enter');
    await p.waitForURL(/\/admin(?!\/sign-in)/, { timeout: 10000 }).catch(() => {});
  }
  await p.close();
}

async function fillForm(p, btn) {
  return btn.evaluate((el, files) => {
    const form = el.form || el.closest('form');
    if (!form) return { form: false };
    const filled = [];
    for (const f of form.querySelectorAll('input, textarea, select')) {
      if (f.disabled || f.type === 'hidden' || f.readOnly) continue;
      if (f.type === 'file') { if (f.required || !f.files.length) filled.push('file:' + (f.accept || '*')); continue; }
      if (f.type === 'checkbox' || f.type === 'radio') {
        if (f.required && !form.querySelector(`[name="${f.name}"]:checked`)) { f.checked = true; filled.push(f.name); }
        continue;
      }
      if (f.value) continue;
      let v = 'Audit test';
      if (f.tagName === 'SELECT') { const o = [...f.options].find((o) => o.value); if (o) f.value = o.value; filled.push(f.name); continue; }
      if (f.type === 'number' || f.type === 'range') v = f.min && Number(f.min) > 0 ? f.min : '1';
      else if (f.type === 'email') v = 'audit@example.com';
      else if (f.type === 'url') v = 'https://example.com';
      else if (f.type === 'tel') v = '0123456789';
      else if (f.type === 'date') v = '2026-12-15';
      else if (f.type === 'time') v = '10:00';
      else if (f.type === 'datetime-local') v = '2026-12-15T10:00';
      else if (f.type === 'password') v = '246810';
      else if (f.type === 'color') v = '#e2a93b';
      else if (f.type === 'search') continue;
      else if (/staff/i.test(f.name + f.id)) v = 'D10014';
      else if (f.pattern) { try { if (!new RegExp('^(?:' + f.pattern + ')$').test(v)) v = '1'; } catch {} }
      if (f.maxLength > 0 && v.length > f.maxLength) v = v.slice(0, f.maxLength);
      f.value = v;
      f.dispatchEvent(new Event('input', { bubbles: true }));
      f.dispatchEvent(new Event('change', { bubbles: true }));
      filled.push(f.name || f.id || f.type);
    }
    const invalid = [...form.querySelectorAll(':invalid')].filter((x) => x.tagName !== 'FORM' && x.tagName !== 'FIELDSET').map((x) => `${x.name || x.id || x.type} (${x.validationMessage})`);
    return { form: true, filled, invalid, action: form.getAttribute('action') || '(server action)' };
  });
}

async function setFiles(p, btn, files) {
  const inputs = await btn.evaluateHandle((el) => {
    const form = el.form || el.closest('form');
    return form ? [...form.querySelectorAll('input[type=file]')] : [];
  });
  const n = await inputs.evaluate((a) => a.length);
  for (let i = 0; i < n; i++) {
    const h = await inputs.evaluateHandle((a, i) => a[i], i);
    const accept = (await h.evaluate((x) => x.accept)) || '';
    const file = /pdf/.test(accept) ? 'test.pdf' : /image/.test(accept) || !accept ? 'test.png' : null;
    if (file) await h.asElement().setInputFiles(path.join(files, file)).catch(() => {});
  }
}

async function run() {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const rows = [];
  const plan = [
    ['guest', ['/welcome', '/me', '/admin/sign-in', '/kiosk']],
    ['attendee', visited.attendee],
    ['admin', visited.admin],
  ];
  for (const pass of ['safe', 'destructive', 'signout']) {
    for (const [role, pages] of plan) {
      if (pass !== 'safe' && role === 'guest') continue;
      const ctx = await browser.newContext({ viewport: { width: role === 'admin' ? 1280 : 375, height: 900 } });
      await ctx.addInitScript(() => { try { sessionStorage.setItem('ps-splash-seen', '1'); } catch {} });
      if (role !== 'guest') await login(ctx, role);
      const p = await ctx.newPage();
      const errs = [];
      const bad = [];
      p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
      p.on('pageerror', (e) => errs.push('pageerror: ' + String(e).slice(0, 160)));
      p.on('response', (r) => { if (r.status() >= 500 && r.url().startsWith(BASE)) bad.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(BASE, '')); });
      p.on('dialog', (d) => d.accept().catch(() => {}));
      for (const pagePath of pages) {
        if (pass === 'signout' && !/\/me$|\/admin$/.test(pagePath)) continue;
        let count = 0;
        try {
          await p.goto(BASE + pagePath, { waitUntil: 'networkidle', timeout: 30000 });
          count = await p.locator(SUBMITS).count();
        } catch { continue; }
        const seenLabels = {};
        for (let i = 0; i < Math.min(count, 40); i++) {
          try {
            if (i > 0) await p.goto(BASE + pagePath, { waitUntil: 'networkidle', timeout: 30000 });
            if (/sign-in/.test(p.url()) && role !== 'guest') { await login(ctx, role); await p.goto(BASE + pagePath, { waitUntil: 'networkidle', timeout: 30000 }); }
            const btn = p.locator(SUBMITS).nth(i);
            if (!(await btn.count())) break;
            const label = ((await btn.getAttribute('aria-label')) || (await btn.innerText().catch(() => '')) || (await btn.getAttribute('value')) || '').trim().replace(/\s+/g, ' ').slice(0, 60);
            const isOut = SIGN_OUT.test(label);
            const isDestructive = !isOut && DESTRUCTIVE.test(label);
            if (pass === 'safe' && (isOut || isDestructive)) continue;
            if (pass === 'destructive' && !isDestructive) continue;
            if (pass === 'signout' && !isOut) continue;
            seenLabels[label] = (seenLabels[label] || 0) + 1;
            if (seenLabels[label] > 2) continue;
            if (await btn.isDisabled()) { rows.push({ pass, role, page: pagePath, button: label, outcome: 'disabled' }); continue; }
            const info = await fillForm(p, btn);
            await setFiles(p, btn, FILES);
            const before = await p.evaluate(() => document.body.innerText);
            const e0 = errs.length, b0 = bad.length;
            await btn.click({ timeout: 5000 });
            await p.waitForTimeout(1200);
            await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
            const after = await p.evaluate(() => document.body.innerText).catch(() => '');
            const newLines = after.split('\n').filter((l) => l.trim() && !before.includes(l)).slice(0, 40);
            const errLines = newLines.filter((l) => ERROR_TEXT.test(l)).slice(0, 3);
            const row = { pass, role, page: pagePath, button: label, url: p.url().replace(BASE, ''), filled: info.filled, invalid: info.invalid, errors: errs.slice(e0), server5xx: bad.slice(b0), messages: errLines };
            row.outcome = row.server5xx.length || row.errors.some((e) => e.startsWith('pageerror')) ? 'BROKEN' : info.invalid && info.invalid.length ? 'blocked by form check' : errLines.length ? 'message' : 'ok';
            rows.push(row);
            process.stdout.write(row.outcome === 'ok' ? '.' : row.outcome[0]);
          } catch (e) {
            rows.push({ pass, role, page: pagePath, outcome: 'click failed', detail: String(e).split('\n')[0].slice(0, 160) });
            process.stdout.write('x');
          }
        }
      }
      await ctx.close();
    }
  }
  fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
  await browser.close();
  console.log('\ndone', rows.length);
}
run();
