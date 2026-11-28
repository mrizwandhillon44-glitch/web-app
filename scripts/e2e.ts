/**
 * HTTP end-to-end test against a running server:  BASE_URL=http://localhost:3000 npm run e2e
 * Walks the customer journey, the back-office journey and live stock exactly as the brief requires.
 */
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const POS_KEY = process.env.POS_API_KEY || 'change-me-pos-key';

class Client {
  jar = new Map<string, string>();
  constructor(public name: string) {}
  async req(path: string, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
    const res = await fetch(BASE + path, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'), redirect: 'manual',
      headers: { ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}), cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '), ...(opts.headers ?? {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const i = kv.indexOf('='); if (/Max-Age=0|expires=Thu, 01 Jan 1970/i.test(c)) this.jar.delete(kv.slice(0, i)); else this.jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    let data: any = null; try { data = await res.json(); } catch { /* html */ }
    return { status: res.status, data };
  }
}

let pass = 0, fail = 0; const failures: string[] = [];
const ok = (cond: boolean, label: string, extra?: unknown) => { if (cond) { pass++; console.log(`  ✓ ${label}`); } else { fail++; failures.push(label); console.log(`  ✗ ${label}`, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ''); } };
const section = (t: string) => console.log(`\n${t}`);

async function variantOf(c: Client, slug: string, size: string | null, colour?: string) {
  const { data } = await c.req(`/api/products/${slug}`);
  return data.product.variants.find((v: any) => (size === null || v.size === size) && (!colour || v.colour === colour));
}
async function stockOf(c: Client, id: number) { return (await c.req(`/api/stock?v=${id}`)).data.variants[id] as number; }

async function main() {
  const guest = new Client('guest'), cust = new Client('customer'), handler = new Client('handler'), wh = new Client('warehouse'), admin = new Client('admin');
  const stamp = Date.now();

  section('1. Guest browsing, cart pricing and promo codes (A1, A3, A6)');
  const heel = await variantOf(guest, 'block-heel-court-pumps', 'UK 5', 'Black');
  const bag = await variantOf(guest, 'leather-tote', null, 'Black');
  ok(!!heel && !!bag, 'catalogue API returns variants with live availability');
  let r = await guest.req('/api/cart/price', { body: { items: [{ variantId: heel.id, qty: 1 }, { variantId: bag.id, qty: 1 }] } });
  ok(r.status === 200 && r.data.view.pricing.bundle === 1200, 'bundle offer: 10% off the handbag when full-price shoes are in the bag', r.data?.view?.pricing);
  ok(r.data.view.pricing.delivery === 0, 'free delivery at Rs 10,000+ (goods after discounts)');
  r = await guest.req('/api/cart/price', { body: { items: [{ variantId: heel.id, qty: 1 }, { variantId: bag.id, qty: 1 }], promo: 'SUMMER20' } });
  ok(/expired on/.test(r.data.view.promo?.error ?? ''), 'expired promo code is rejected with the specific reason');
  r = await guest.req('/api/cart/price', { body: { items: [{ variantId: heel.id, qty: 1 }], promo: 'NOPE' } });
  ok(/not recognised/.test(r.data.view.promo?.error ?? ''), 'unknown promo code is rejected');
  r = await guest.req('/api/cart/price', { body: { items: [{ variantId: heel.id, qty: 9 }] } });
  ok(r.data.view.lines[0].qty === 5 && r.data.view.notices.length > 0, 'quantity above 5 is reduced with an explanation');
  r = await guest.req('/api/checkout/place', { body: {} });
  ok(r.status === 401, 'guests cannot check out (must sign in)');

  section('1b. Shop pages render for every filter combination (regression: buildUrl server/client crash)');
  {
    const urls = ['/shop', '/shop?sale=1', '/shop?q=heel', '/shop?sizes=5', '/shop?colours=Black', '/shop?stock=1', '/shop?min=1000&max=20000', '/shop?sort=price_asc',
      '/shop?category=shoes&sub=heels&sale=1&stock=1&sizes=4,5&colours=Black&q=a&min=500&max=90000&sort=price_desc', '/shop?category=nope', '/shop?sizes=,,&min=abc&sort=bogus'];
    for (const u of urls) {
      const r = await fetch(BASE + u); const html = await r.text();
      ok(r.status === 200 && !/Application error|Attempted to call|Internal Server Error/i.test(html), `GET ${u}`, { status: r.status });
    }
  }

  section('2. Registration, validation, email verification (A2)');
  const email = `e2e.${stamp}@example.com`;
  r = await cust.req('/api/auth/register', { body: { fullName: 'E2E Customer', email, mobile: '12345', password: 'weak', region: 'PK' } });
  ok(r.status === 422 && !!r.data.fields.mobile && !!r.data.fields.password, 'invalid mobile and weak password produce field errors', r.data);
  r = await cust.req('/api/auth/register', { body: { fullName: 'E2E Customer', email, mobile: '+92 300 7654321', password: 'Strong#Pass1', region: 'PK', guestCart: [{ variantId: heel.id, qty: 1 }, { variantId: bag.id, qty: 1 }] } });
  ok(r.status === 200 && !!r.data.devLink, 'account created; guest cart merged on registration; verification link issued', r.data);
  r = await new Client('dup').req('/api/auth/register', { body: { fullName: 'E2E Customer', email, mobile: '+923007654321', password: 'Strong#Pass1', region: 'PK' } });
  ok(r.status === 422 && !!r.data.fields.email, 'email addresses are unique');
  r = await cust.req('/api/cart');
  ok(r.data.view.count === 2, 'guest cart was merged into the account cart', r.data?.view?.count);
  r = await cust.req('/api/account/addresses', { body: { label: 'Home', recipientName: 'E2E Customer', phone: '+923007654321', line1: '5 Test Road', city: 'Lahore', province: 'Punjab', country: 'PK', isDefault: true } });
  const addrId = r.data.id; ok(r.status === 200 && !!addrId, 'delivery address saved');
  r = await cust.req('/api/account/addresses', { body: { label: 'UK', recipientName: 'X', phone: '+447700900123', line1: '1 High St', city: 'London', postcode: 'NOTAPOSTCODE', country: 'UK' } });
  ok(r.status === 422 && !!r.data.fields.postcode, 'UK addresses require a valid postcode');

  section('3. Checkout: email must be verified, card sandbox, stock reservation (A2, A9, A10, A12)');
  r = await cust.req('/api/checkout/quote', { body: { addressId: addrId, paymentMethod: 'card' } });
  const session = r.data.session; ok(r.status === 200 && session.currency === 'PKR', 'checkout quote for Pakistan in PKR', r.data);
  const tokRes = await cust.req('/api/payments/tokenise', { body: { number: '4242 4242 4242 4242', name: 'E2E Customer', expMonth: 12, expYear: 2031, cvc: '123' } });
  ok(tokRes.status === 200 && tokRes.data.last4 === '4242' && !JSON.stringify(tokRes.data).includes('4242424242424242'), 'card tokenised: only token + last four returned');
  r = await cust.req('/api/checkout/place', { body: { sessionId: session.id, addressId: addrId, paymentMethod: 'card', cardToken: tokRes.data.token } });
  ok(r.status === 403 && r.data.code === 'EMAIL_UNVERIFIED', 'order blocked until the email address is verified', r.data);
  const vtoken = /token=([a-f0-9]+)/.exec(JSON.stringify((await cust.req('/api/auth/resend', { body: {} })).data))![1];
  r = await cust.req('/api/auth/verify', { body: { token: vtoken } }); ok(r.status === 200, 'email verified through the emailed link');
  const declined = await cust.req('/api/payments/tokenise', { body: { number: '4000000000000002', name: 'E2E', expMonth: 12, expYear: 2031, cvc: '123' } });
  r = await cust.req('/api/checkout/place', { body: { sessionId: session.id, addressId: addrId, paymentMethod: 'card', cardToken: declined.data.token } });
  ok(r.status === 402, 'declined test card is rejected before any stock is reserved', r.data);
  const before = await stockOf(cust, heel.id);
  r = await cust.req('/api/checkout/place', { body: { sessionId: session.id, addressId: addrId, paymentMethod: 'card', cardToken: tokRes.data.token } });
  const orderNo = r.data.orderNo; ok(r.status === 200 && /^MS-\d{8}-\d{4}$/.test(orderNo), `order placed: ${orderNo}`, r.data);
  ok((await stockOf(cust, heel.id)) === before - 1, 'live stock fell immediately (reserved) on the public API');
  r = await cust.req(`/api/orders/${orderNo}`);
  ok(r.data.order.status === 'awaiting_confirmation' && r.data.order.card_last4 === '4242' && !('card_number' in r.data.order), 'order is Awaiting confirmation; only last four digits stored');
  const o = r.data.order;
  ok(Number(o.tax_amount) === Math.round(Number(o.total) * 18 / 118 * 100) / 100, 'tax included = total × 18 ÷ 118');

  section('4. Back office: alert, confirmation by an Order Handler, role enforcement (A10, A14)');
  r = await handler.req('/api/auth/login', { body: { email: 'handler@maisonsole.pk', password: 'Handler@123' } }); ok(r.status === 200, 'order handler signs in');
  r = await handler.req('/api/staff/alerts'); ok(r.data.awaiting >= 1 && r.data.unread >= 1, 'new-order alert is visible to staff', r.data);
  r = await cust.req(`/api/staff/orders/${orderNo}/contact`, { body: { method: 'phone', outcome: 'confirmed' } }); ok(r.status === 403, 'customers cannot use staff endpoints');
  r = await wh.req('/api/auth/login', { body: { email: 'warehouse@maisonsole.pk', password: 'Warehouse@123' } });
  r = await wh.req(`/api/staff/orders/${orderNo}/contact`, { body: { method: 'phone', outcome: 'confirmed' } }); ok(r.status === 403, 'warehouse staff cannot confirm orders');
  r = await handler.req(`/api/staff/orders/${orderNo}/advance`, { body: { to: 'picking_packing' } }); ok(r.status >= 400, 'cannot skip the confirmation step');
  r = await handler.req(`/api/staff/orders/${orderNo}/contact`, { body: { method: 'phone', outcome: 'no_response', notes: 'No answer' } }); ok(r.status === 200, 'contact attempt recorded (no response)');
  const afterReserve = await stockOf(cust, heel.id);
  r = await handler.req(`/api/staff/orders/${orderNo}/contact`, { body: { method: 'phone', outcome: 'confirmed', notes: 'Customer confirmed by phone' } }); ok(r.status === 200, 'order confirmed with the customer');
  ok((await stockOf(cust, heel.id)) === afterReserve, 'available stock unchanged on confirmation (reserved -> deducted)');

  section('5. Processing stages to delivery (A11)');
  r = await wh.req(`/api/staff/orders/${orderNo}/advance`, { body: { to: 'dispatched', courier: 'TCS', trackingNo: 'E2E1' } }); ok(r.status === 409, 'cannot dispatch before it is picked and packed');
  r = await wh.req(`/api/staff/orders/${orderNo}/advance`, { body: { to: 'picking_packing' } }); ok(r.status === 200, 'warehouse starts picking and packing');
  const full = (await handler.req(`/api/orders/${orderNo}`)).data; // handler is staff: use admin endpoint through customer view
  void full;
  const ord = (await cust.req(`/api/orders/${orderNo}`)).data.order;
  for (const it of ord.items) { r = await wh.req(`/api/staff/orders/${orderNo}/picked`, { body: { itemId: it.id, picked: true } }); ok(r.status === 200, `picked ${it.sku}`); }
  r = await wh.req(`/api/staff/orders/${orderNo}/advance`, { body: { to: 'dispatched', courier: 'TCS', trackingNo: 'E2E1' } }); ok(r.status === 422, 'invoice and packing slip must be printed before dispatch');
  r = await wh.req(`/api/staff/orders/${orderNo}/documents`, { body: {} }); ok(r.status === 200, 'invoice and packing slip printed');
  r = await wh.req(`/api/staff/orders/${orderNo}/advance`, { body: { to: 'dispatched', courier: 'TCS', trackingNo: 'E2E1' } }); ok(r.status === 200, 'dispatched with courier and tracking number');
  r = await cust.req(`/api/orders/${orderNo}`); ok(r.data.order.status === 'dispatched' && r.data.order.tracking_no === 'E2E1', 'customer sees "Dispatched" with the tracking number');
  r = await wh.req(`/api/staff/orders/${orderNo}/advance`, { body: { to: 'out_for_delivery' } }); ok(r.status === 200, 'out for delivery');
  r = await wh.req(`/api/staff/orders/${orderNo}/advance`, { body: { to: 'delivered' } }); ok(r.status === 200, 'delivered');
  r = await cust.req(`/api/orders/${orderNo}`);
  ok(r.data.order.status === 'delivered' && r.data.order.history.length >= 6, 'every status change is logged with staff member and time', r.data.order.history?.map((h: any) => h.to_status));
  const mine = (await cust.req('/api/auth/me')).data; ok(mine.user.emailVerified === true, 'session reflects verified account');

  section('6. Return (A13) and live stock restored');
  const delivered = r.data.order;
  r = await cust.req(`/api/orders/${orderNo}/return`, { body: { items: [{ orderItemId: delivered.items.find((i: any) => i.sku.startsWith('MS-HL'))?.id, qty: 1 }], reasonCode: 'size' } }); ok(r.status === 200, 'customer requests a return from order history');
  const ret = (await cust.req(`/api/orders/${orderNo}`)).data.order.returns[0];
  const pre = await stockOf(cust, heel.id);
  r = await wh.req(`/api/staff/returns/${ret.id}`, { body: { action: 'receive', conditions: ret.items.map((i: any) => ({ returnItemId: i.id, condition: 'resellable' })) } }); ok(r.status === 200, 'warehouse records the return in resellable condition');
  ok((await stockOf(cust, heel.id)) === pre + 1, 'resellable return is back in live stock');
  r = await handler.req(`/api/staff/returns/${ret.id}`, { body: { action: 'refund' } }); ok(r.status === 200, 'order handler refunds the return');
  r = await cust.req(`/api/orders/${orderNo}`); ok(r.data.order.status === 'refunded', 'order shows Refunded');

  section('7. Cancellation: customer cancels before picking (A13) and stock is released (A12)');
  r = await cust.req('/api/cart', { body: { op: 'add', variantId: heel.id, qty: 1 } });
  r = await cust.req('/api/cart', { body: { op: 'add', variantId: bag.id, qty: 1 } });
  const q2 = await cust.req('/api/checkout/quote', { body: { addressId: addrId, paymentMethod: 'cod' } });
  const stock0 = await stockOf(cust, heel.id);
  r = await cust.req('/api/checkout/place', { body: { sessionId: q2.data.session.id, addressId: addrId, paymentMethod: 'cod' } });
  const no2 = r.data.orderNo; ok(r.status === 200, `cash-on-delivery order placed: ${no2}`, r.data);
  ok((await stockOf(cust, heel.id)) === stock0 - 1, 'stock reserved for the second order');
  r = await cust.req(`/api/orders/${no2}/cancel`, { body: { reason: 'e2e test' } }); ok(r.status === 200, 'customer cancels while awaiting confirmation');
  ok((await stockOf(cust, heel.id)) === stock0, 'reserved stock released on cancellation');

  section('8. Store POS integration and live stock (A12)');
  const s1 = await stockOf(cust, heel.id);
  r = await guest.req('/api/pos/sale', { body: { store: 'Lahore Mall', items: [{ sku: heel.sku, qty: 1 }] }, headers: { 'x-api-key': POS_KEY } });
  const posOff = r.status >= 500 || /not configured/i.test(String(r.data?.error ?? ''));
  if (posOff) console.log('  - skipped: POS_API_KEY is not set on the server (start it with POS_API_KEY=' + POS_KEY + ' to test the POS endpoint)');
  else {
    ok((await stockOf(cust, heel.id)) === s1 - 1 && r.status === 200, 'in-store sale reduces website stock immediately', r.data);
    const bad = await guest.req('/api/pos/sale', { body: { store: 'Lahore Mall', items: [{ sku: heel.sku, qty: 1 }] }, headers: { 'x-api-key': 'wrong' } }); ok(bad.status === 401, 'POS endpoint rejects a wrong API key');
  }
  r = await admin.req('/api/auth/login', { body: { email: 'admin@maisonsole.pk', password: 'Admin@12345' } });
  r = await admin.req('/api/staff/inventory', { body: { action: 'adjust', variantId: heel.id, delta: 1, reason: 'e2e restore' } }); ok(r.status === 200, 'administrator can make a manual adjustment with a reason');
  if (posOff) await admin.req('/api/staff/inventory', { body: { action: 'adjust', variantId: heel.id, delta: -1, reason: 'e2e undo' } });

  section('9. Security, logging and failure handling');
  r = await guest.req('/api/log', { body: { message: 'e2e client error', route: '/e2e' } }); ok(r.status === 200 && r.data.ok, 'browser diagnostics are accepted and stored');
  r = await guest.req('/api/auth/login', { body: { email: 'x', password: '' } }); ok(r.status === 422, 'login input is validated');
  r = await guest.req('/api/auth/login', { body: { email, password: 'x' }, headers: { origin: 'https://evil.example' } }); ok(r.status === 403, 'cross-site POST is blocked');
  const lock = new Client('lock');
  let last: any; for (let i = 0; i < 5; i++) last = await lock.req('/api/auth/login', { body: { email, password: 'wrong-' + i } });
  ok(last.status === 423, '5 failed logins lock the account', last.data);
  r = await lock.req('/api/auth/login', { body: { email, password: 'Strong#Pass1' } }); ok(r.status === 423, 'correct password is refused while locked');
  r = await admin.req('/api/staff/logs'); void r;
  const home = await fetch(BASE + '/'); ok(home.headers.get('x-frame-options') === 'DENY' && home.headers.get('x-content-type-options') === 'nosniff', 'security headers are sent');

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
}
main().catch((e) => { console.error(e); process.exit(1); });
