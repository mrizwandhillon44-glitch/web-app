# User guide

## Customers

**Browse & search.** Anyone can browse without an account. Use the filters (category, sub-category, size, colour, price, in stock, on sale) and sort (newest, price, best selling). Search from the magnifier. Products that are out of stock in every size move to the end of the list (and disappear with *In stock only*). The currency toggle (guests) switches PKR ⇄ GBP; once you register, your region sets the currency.

**Choose a variant.** On a product page pick a colour, then a size (shoes, belts) or material (bags). Sizes that are sold out are struck through; *Only X left* appears at 1–5 units. The shoe size guide is under *Size guide*. Stock updates on the page about every 15 seconds.

**Bag.** *Add to bag* needs a variant. Adding does **not** reserve stock. Change quantities (max 5 per item) or remove items. If stock falls or a price changes, the bag updates and tells you why. Enter a promo code (one per order, not valid on sale items); a rejected code explains the reason. Guest bags last for the browser session; signed-in bags are kept for 30 days. If something goes wrong, a copy of your bag is kept on your device and can be restored from the empty-bag page.

**Register / sign in.** Registration needs name, unique email, mobile (+92 3xx… or +44 7xx…), a password (8+ characters with upper case, lower case, number) and region. **Verify your email** (link) before your first order. Five wrong passwords lock the account for 15 minutes. *Forgot password* sends a link valid for 30 minutes. Your guest bag is merged when you sign in.

**Checkout.** Choose or add a delivery address (up to 5 saved; Pakistan needs city + province, UK a valid postcode). The currency follows the delivery country. Pay by card (everywhere), cash on delivery (Pakistan, up to Rs 50,000, Rs 100 fee) or bank transfer (Pakistan, pay within 48 h). For UK orders the exchange rate is locked for 30 minutes (countdown shown). The summary shows discounts in order, delivery, total and the tax included.

**After ordering.** You get an acknowledgement by email and SMS and an order number `MS-YYYYMMDD-NNNN`. A team member contacts you to confirm; nothing is processed until then. Track progress at *Track order*; you are notified at every status change. You can cancel yourself until Picking & Packing starts. Within 14 days of delivery request a return from the order page (not for pierced jewellery). Full-price items are refunded to the original payment method; sale items are exchanged or become store credit.

**Account.** Overview (loyalty tier and progress, spend, store credit), orders, addresses, wishlist (heart icon), profile.

## Staff

All staff sign in at `/login`. Menus show only what your role may do.

### Order Handler
1. **Dashboard / Orders → Awaiting confirmation**: new orders trigger an alert (toast + badge) and show the time left before automatic cancellation.
2. Open an order → *Next action*. Record each contact attempt: method, outcome (**Confirmed**, **Amended**, **Cancelled by customer**, **No response**) and notes. Cash-on-delivery and bank-transfer orders must be confirmed by **phone**. Up to 3 no-response attempts; after the deadline (24 h, 48 h for bank transfer) the order cancels automatically, stock is released and cards refunded.
3. **Amended:** reduce quantities / remove items / change the delivery address; discounts, delivery, tax and total are recalculated. Then record *Confirmed*.
4. *Confirmed* deducts stock permanently. Bank-transfer orders: *Mark bank transfer received*.
5. Cancel orders until dispatch; reject or refund returns (*Returns* queue / order page).

### Warehouse / Dispatch
1. **Confirmed → Start picking & packing**. Tick each item on the pick list; **Print invoice & packing slip**; enter courier and tracking number; **Dispatch**.
2. **Out for delivery → Delivered** (cash-on-delivery: tick *cash collected*) or **Delivery failed** (reason required). Up to 2 further attempts, then **Returned to sender** (stock restored).
3. **Returns:** record each item's condition – only *resellable* items go back into stock.
4. **Inventory → Receive / POS / adjust:** book supplier deliveries and simulate till sales.

### Administrator
Everything above plus: **Products** (create/edit, price & sale price, hide/discontinue, add variants), **Categories**, **Promo codes**, **Rules & exchange rate** (every Annexe A rate/threshold, live/manual exchange rate), **Users** (create staff, change roles, disable, unlock), **Error logs**, **Notifications** outbox, manual stock adjustments (reason required).

### Dashboard
Orders awaiting confirmation with time remaining · orders by status · sales by category · daily/weekly totals and 14-day chart · top 10 products · low-stock variants · average time per stage · confirmed vs cancelled %.
