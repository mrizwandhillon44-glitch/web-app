const { chromium } = require('playwright');
const BASE = process.env.BASE || "http://localhost:3000";
const bad = []; let pages = 0; require('fs').mkdirSync('tests/ui/shots', { recursive: true });
async function login(page, email, pw) {
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await page.fill('#email', email); await page.fill('input[type=password]', pw);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15000 }); await page.waitForLoadState('networkidle');
}
async function visit(page, tag, path) {
  const errs = [];
  const onC = m => { if (m.type() === 'error' && !/status of (4\d\d)|ERR_TUNNEL_CONNECTION_FAILED/.test(m.text())) errs.push('console: ' + m.text().slice(0, 160)); };
  const onP = e => errs.push('pageerror: ' + e.message.slice(0, 160));
  const onF = r => { if (r.status() >= 500) errs.push(`HTTP ${r.status()} ${r.url().replace(BASE, '')}`); };
  page.on('console', onC); page.on('pageerror', onP); page.on('response', onF);
  const r = await page.goto(BASE + path, { waitUntil: 'networkidle' }).catch(e => ({ status: () => 0, err: e.message }));
  await page.waitForTimeout(250);
  const st = r.status();
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, txt: document.body.innerText }));
  if (/Unhandled Runtime Error|Application error|Attempted to call|Build Error|Internal Server Error/i.test(m.txt)) errs.push('error text on page');
  if (m.sw > m.cw + 1) errs.push(`overflow ${m.sw}>${m.cw}`);
  if (st >= 500 || st === 0) errs.push('status ' + st);
  page.off('console', onC); page.off('pageerror', onP); page.off('response', onF);
  pages++; if (errs.length) bad.push(`[${tag}] ${path} -> ${errs.join(' | ')}`);
  return st;
}
(async () => {
  const b = await chromium.launch();
  const slugs = await (async () => { const r = await fetch(BASE + '/shop'); const h = await r.text(); return [...new Set([...h.matchAll(/\/product\/([a-z0-9-]+)/g)].map(m => m[1]))]; })();
  const all = await (await fetch(BASE + '/api/search?q=a')).json().catch(() => null);
  console.log('product slugs found on /shop:', slugs.length);
  for (const vp of [{ n: 'm390', w: 390, h: 844 }, { n: 'd1366', w: 1366, h: 800 }]) {
    // guest
    let ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h } }); let page = await ctx.newPage();
    for (const s of slugs) await visit(page, vp.n + ' guest', '/product/' + s);
    for (const p of ['/', '/shop', '/cart', '/about', '/track-order', '/login', '/register', '/forgot-password']) await visit(page, vp.n + ' guest', p);
    await ctx.close();
    // customer with cart + account
    ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h } }); page = await ctx.newPage();
    await login(page, 'emma@example.co.uk', 'Customer@123');
    await visit(page, vp.n + ' customer', '/product/city-court-sneakers');
    await page.locator('button.chip[aria-pressed]:not([disabled])').first().click(); await page.getByRole('button', { name: /add to bag/i }).first().click(); await page.waitForTimeout(1200);
    for (const p of ['/', '/cart', '/checkout', '/account', '/account?tab=orders', '/shop?sale=1']) await visit(page, vp.n + ' customer', p);
    const orders = await page.evaluate(async () => (await (await fetch('/api/account/orders')).json().catch(() => ({}))));
    const html = await (await fetch(BASE + '/track-order')).text();
    await ctx.close();
    // staff
    for (const [who, em, pw] of [['admin', 'admin@maisonsole.pk', 'Admin@12345'], ['handler', 'handler@maisonsole.pk', 'Handler@123'], ['warehouse', 'warehouse@maisonsole.pk', 'Warehouse@123']]) {
      ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h } }); page = await ctx.newPage();
      await login(page, em, pw);
      const list = who === 'admin' ? ['/admin', '/admin/categories', '/admin/inventory', '/admin/logs', '/admin/orders', '/admin/outbox', '/admin/products', '/admin/promos', '/admin/returns', '/admin/settings', '/admin/users'] : ['/admin', '/admin/orders', '/admin/returns', '/admin/inventory'];
      for (const p of list) await visit(page, vp.n + ' ' + who, p);
      if (who === 'admin') {
        // first order + print + first product edit
        const ohtml = await (await page.request.get(BASE + '/admin/orders')).text();
        const on = ohtml.match(/\/admin\/orders\/(MS-[0-9-]+)/); if (on) { await visit(page, vp.n + ' admin', '/admin/orders/' + on[1]); await visit(page, vp.n + ' admin', `/admin/orders/${on[1]}/print`); }
        const phtml = await (await page.request.get(BASE + '/admin/products')).text();
        const pid = phtml.match(/\/admin\/products\/(\d+)/); if (pid) await visit(page, vp.n + ' admin', '/admin/products/' + pid[1]);
        const ops = [...ohtml.matchAll(/\/admin\/orders\/(MS-[0-9-]+)/g)].slice(0, 1);
      }
      await ctx.close();
    }
  }
  await b.close();
  console.log('pages visited:', pages); console.log('PROBLEMS:', bad.length); bad.forEach(x => console.log(' -', x));
})();
