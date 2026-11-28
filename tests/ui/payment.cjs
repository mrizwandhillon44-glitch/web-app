const { chromium } = require('playwright');
const BASE = process.env.BASE || "http://localhost:3000";
const SHOTS = process.env.SHOTS || './tests/ui/shots'; require('fs').mkdirSync(SHOTS, { recursive: true });
const log = (...a) => console.log(...a);
async function login(page, email, pw) {
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await page.fill('input[type=email], input[name=email], #email', email);
  await page.fill('input[type=password]', pw);
  await Promise.all([page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15000 }).catch(() => {}), page.getByRole('button', { name: 'Sign in', exact: true }).click()]);
  await page.waitForLoadState('networkidle');
}
async function addFirstProduct(page) {
  await page.goto(BASE + '/shop?category=shoes', { waitUntil: 'networkidle' });
  const href = await page.locator('a[href^="/product/"]').first().getAttribute('href');
  await page.goto(BASE + href, { waitUntil: 'networkidle' });
  const sizeBtn = page.locator('button.chip[aria-pressed]:not([disabled])').first();
  if (await sizeBtn.count()) await sizeBtn.click();
  const add = page.getByRole('button', { name: /add to bag/i }).first();
  await add.click();
  await page.waitForTimeout(1500);
  const hdr = await page.locator('.toast, [role=status]').allInnerTexts().catch(()=>[]); console.log('   add toast:', JSON.stringify(hdr).slice(0,120));
  return href;
}
async function fillCard(page, num, exp = '12/30', cvc = '123', name = 'Test User') {
  await page.fill('#cc-name', name); await page.fill('#cc-num', num); await page.fill('#cc-exp', exp); await page.fill('#cc-cvc', cvc);
}
async function pay(page, label) {
  const btn = page.locator('button.btn-accent.btn-lg');
  await btn.click();
  await page.waitForTimeout(2500);
  const url = page.url();
  const alert = await page.locator('[role=alert]').allInnerTexts().catch(() => []);
  const errs = await page.locator('.field .error, .err, [id$=-err]').allInnerTexts().catch(() => []);
  return { url, alert, errs };
}
(async () => {
  const b = await chromium.launch();
  const problems = [];
  for (const sc of [
    { name: 'PK', email: 'ayesha@example.com', cur: 'PKR' },
    { name: 'UK', email: 'emma@example.co.uk', cur: 'GBP' },
  ]) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') problems.push(`[${sc.name}] console: ${m.text().slice(0, 160)}`); });
    page.on('pageerror', e => problems.push(`[${sc.name}] pageerror: ${e.message.slice(0, 160)}`));
    page.on('response', r => { if (r.status() >= 400 && r.url().includes('/api/')) log(`   [${sc.name}] ${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`); });
    await login(page, sc.email, 'Customer@123');
    log(`\n=== ${sc.name} logged in -> ${page.url()}`);
    const href = await addFirstProduct(page);
    log('added', href);
    await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}/${sc.name}-checkout.png`, fullPage: true });
    log('checkout h1:', (await page.locator('h1').first().innerText()), '| button:', (await page.locator('button.btn-accent.btn-lg').innerText().catch(() => 'NO BUTTON')));
    log('alerts:', await page.locator('[role=alert]').allInnerTexts());

    // 1. invalid card
    await fillCard(page, '1234 5678 9012 3456'); let r = await pay(page, 'invalid'); log('invalid card ->', JSON.stringify(r));
    // 2. expired
    await fillCard(page, '4242 4242 4242 4242', '01/20'); r = await pay(page, 'expired'); log('expired ->', JSON.stringify(r));
    // 3. declined
    await fillCard(page, '4000 0000 0000 0002'); r = await pay(page, 'declined'); log('declined ->', JSON.stringify(r));
    // 4. insufficient
    await fillCard(page, '4000 0000 0000 9995'); r = await pay(page, 'insufficient'); log('insufficient ->', JSON.stringify(r));
    // 5. success
    await fillCard(page, '4242 4242 4242 4242'); r = await pay(page, 'ok'); log('SUCCESS ->', JSON.stringify(r));
    await page.screenshot({ path: `${SHOTS}/${sc.name}-after-pay.png`, fullPage: true });
    if (!/order-confirmation/.test(r.url)) problems.push(`[${sc.name}] card payment did not reach confirmation: ${JSON.stringify(r)}`);

    if (sc.name === 'PK') {
      for (const m of ['cod', 'bank_transfer']) {
        await addFirstProduct(page);
        await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
        await page.locator(`input[name=pay]`).nth(m === 'cod' ? 1 : 2).check({ force: true });
        await page.waitForTimeout(1200);
        r = await pay(page, m); log(m, '->', JSON.stringify(r));
        if (!/order-confirmation/.test(r.url)) problems.push(`[PK] ${m} did not reach confirmation: ${JSON.stringify(r)}`);
      }
    }
    await ctx.close();
  }
  await b.close();
  log('\nPROBLEMS', problems.length); problems.forEach(p => log(' -', p));
})();
