// Manual browser check (14 Dec 2026): the set-password screen saves only when its button is pressed, never on a password
// manager filling the field or pressing Enter. Needs `npx vite preview --port 4174` running. node scripts/check-reset-autofill.cjs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  let saves = 0;
  const user = { id: 'u1', aud: 'authenticated', email: 't@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  const sess = { access_token: 'aaa.bbb.ccc', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now()/1000)+3600, refresh_token: 'r', user };
  await p.route(/supabase\.co/, async (r) => {
    const u = r.request().url(), m = r.request().method();
    if (u.includes('/auth/v1/verify')) return r.fulfill({ json: sess });
    if (u.includes('/auth/v1/user') && m === 'PUT') { saves++; return r.fulfill({ json: user }); }
    if (u.includes('/auth/v1/user')) return r.fulfill({ json: user });
    return r.fulfill({ json: [] });
  });
  await p.route(/\/api\//, (r) => r.fulfill({ json: {} }));
  await p.goto('http://localhost:4174/auth/confirm?token_hash=abc&type=recovery'); await p.waitForTimeout(2500);
  const f = p.locator('input[autocomplete="new-password"]');
  console.log('set-password screen shown:', await f.count() === 1);
  // a password manager: sets the value and fires input/change, then (Chrome on Android) presses Enter
  await f.evaluate((el) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, 'Gen3rated-Pass!x9'); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await p.waitForTimeout(500); console.log('saves after autofill:', saves);
  await f.press('Enter'); await p.waitForTimeout(800); console.log('saves after Enter:', saves);
  await p.getByRole('button', { name: /save|set|update/i }).last().click(); await p.waitForTimeout(1200);
  console.log('saves after pressing the button:', saves);
  console.log('errors', errs); await b.close();
})();
