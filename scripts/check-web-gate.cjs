// Browser check of the website gate (task 22, stage E). Run the built site with
// `npx vite preview --host 127.0.0.1 --port 4173`, then: node scripts/check-web-gate.cjs
// (127.0.0.1, not localhost: localhost is left ungated for development.)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const U = 'http://127.0.0.1:4173/';
  const has = async (p, txt) => (await p.getByText(txt, { exact: false }).count()) > 0;
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => Object.defineProperty(Document.prototype, 'referrer', { get: () => 'android-app://uk.newbroman.spiewnik/' }));
  await p.goto(U); await p.waitForTimeout(2500);
  console.log('play app: gate =', await has(p, 'Get it on Google Play'), '| sign-in shown =', await has(p, 'Continue with Google'));
  const p2 = await ctx.newPage(); await p2.goto(U); await p2.waitForTimeout(2500);
  console.log('same phone, later browser visit: gate =', await has(p2, 'Get it on Google Play'), '| sign-in shown =', await has(p2, 'Continue with Google'));
  const ctx2 = await b.newContext(); const p3 = await ctx2.newPage();
  await p3.addInitScript(() => Object.defineProperty(Document.prototype, 'referrer', { get: () => 'android-app://app.spiewnik.twa/' }));
  await p3.goto(U); await p3.waitForTimeout(2500);
  console.log('old Play app: gate =', await has(p3, 'Get it on Google Play'));
  const p4 = await (await b.newContext()).newPage(); await p4.goto(U + 'privacy.html'); 
  console.log('privacy page outside app:', (await p4.title()) || (await p4.textContent('h1')));
  console.log('page errors:', errs.length ? errs : 'none'); await b.close();
})();
