// Manual browser check (14 Dec 2026): every way Google sign-in can fail in the Android app shows a message (a stand-in app,
// Supabase stubbed). Needs `npx vite preview --port 4174` running. node scripts/check-google-signin-errors.cjs
const { chromium } = require('playwright');
const UA = 'Mozilla/5.0 (Linux; Android 14) wv SpiewnikApp/4 (uk.newbroman.spiewnik; 2.0.1)';
async function run(name, answer, opts = {}) {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA });
  await ctx.addInitScript((answer) => {
    window.__sent = [];
    window.SpiewnikApp = { postMessage(j) { const m = JSON.parse(j); window.__sent.push(m.m);
      const rep = m.m === 'googleSignIn' ? answer : { ok: true, v: null };
      setTimeout(() => window.SpiewnikApp.onmessage({ data: JSON.stringify({ id: m.id, ...rep }) }), 50); } };
  }, answer);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/supabase\.co/, (r) => r.request().url().includes('/token') ? r.fulfill({ status: 400, json: { error: 'invalid_request', error_description: 'Unacceptable audience in id_token', msg: 'Unacceptable audience in id_token' } }) : r.fulfill({ json: {} }));
  await p.goto('http://localhost:4174/' + (opts.path || '')); await p.waitForTimeout(1500);
  if (!opts.path) {
    await p.getByRole('button', { name: /Continue with Google/ }).click(); await p.waitForTimeout(800);
    if (opts.resume) { await p.evaluate(() => document.dispatchEvent(new Event('spiewnik-resume'))); await p.waitForTimeout(3000); }
  }
  const err = await p.locator('.lockerr').allInnerTexts();
  const busy = await p.getByRole('button', { name: /Continue with Google/ }).isDisabled();
  console.log(`${name}: error=${JSON.stringify(err.join(' '))} button-disabled=${busy} sent=${JSON.stringify(await p.evaluate(() => window.__sent))} ${errs.length ? 'PAGE ERRORS ' + errs : ''}`);
  await b.close();
}
(async () => {
  await run('2.0.1 config error', { ok: false, err: 'unavailable' });
  await run('2.0.2 config error', { ok: false, err: 'unavailable|androidx.credentials.TYPE_UNKNOWN: [28444] Developer console is not set up correctly.' });
  await run('Supabase refuses', { ok: true, v: { idToken: 'x.y.z' } });
  await run('cancelled', { ok: false, err: 'cancelled' });
  await run('no account → tab, back unfinished', { ok: false, err: 'no_credential' }, { resume: true });
  await run('error returned in address', null, { path: 'auth/callback#error=access_denied&error_description=Access+denied+by+user' });
})();
