const { chromium } = require('playwright');
require('fs').mkdirSync('tests/ui/shots', { recursive: true });
const BASE = process.env.BASE || "http://localhost:3000";
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('response', r => { if (r.status() >= 400 && r.url().includes('/api/')) console.log('   ', r.status(), r.request().method(), r.url().replace(BASE, '')); });
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  const email = `new${Date.now()}@example.com`;
  await page.goto(BASE + '/register', { waitUntil: 'networkidle' });
  await page.fill('#name', 'Nadia Test'); await page.fill('#email', email); await page.selectOption('#region', 'PK');
  await page.fill('#mobile', '+92 300 1234567'); await page.fill('#password', 'Passw0rd!x1'); await page.fill('#confirm', 'Passw0rd!x1');
  await page.check('input[type=checkbox]');
  await page.getByRole('button', { name: /create account/i }).click();
  await page.waitForTimeout(3000);
  console.log('after register url:', page.url());
  console.log('body snippet:', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 400));
  await page.screenshot({ path: 'tests/ui/shots/new-after-register.png' });
  // add product
  await page.goto(BASE + '/product/city-court-sneakers', { waitUntil: 'networkidle' });
  await page.locator('button.chip[aria-pressed]:not([disabled])').first().click();
  await page.getByRole('button', { name: /add to bag/i }).first().click(); await page.waitForTimeout(1500);
  await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  console.log('checkout url', page.url());
  await page.screenshot({ path: 'tests/ui/shots/new-checkout.png', fullPage: true });
  console.log('verify banner:', await page.getByText(/verify your email/i).count(), '| address form shown:', await page.locator('#co-line1').count(), '| pay btn:', await page.locator('button.btn-accent.btn-lg').count());
  // address
  if (await page.locator('#co-line1').count()) {
    await page.fill('#co-line1', '12 Clifton Block 2'); await page.fill('#co-city', 'Karachi'); await page.selectOption('#co-prov', 'Sindh');
    console.log('phone prefilled:', await page.inputValue('#co-phone'), '| name:', await page.inputValue('#co-name'));
    await page.getByRole('button', { name: /save and use/i }).click(); await page.waitForTimeout(2000);
    console.log('addr errors:', await page.locator('.err, .field .error').allInnerTexts());
  }
  await page.screenshot({ path: 'tests/ui/shots/new-checkout2.png', fullPage: true });
  const btn = page.locator('button.btn-accent.btn-lg');
  console.log('pay button:', await btn.count() ? (await btn.innerText()) + ' disabled=' + await btn.isDisabled() : 'none');
  console.log('reason text:', await page.getByRole('status').allInnerTexts());
  await page.getByRole('button', { name: /verify now/i }).click(); await page.waitForTimeout(2500);
  console.log('after verify: banner', await page.getByText(/verify your email to place/i).count(), '| pay disabled=', await btn.isDisabled());
  await page.fill('#cc-name', 'Nadia Test'); await page.fill('#cc-num', '4242424242424242'); await page.fill('#cc-exp', '1230'); await page.fill('#cc-cvc', '123');
  await btn.click(); await page.waitForTimeout(3000);
  console.log('FINAL url:', page.url());
  await b.close();
})();
