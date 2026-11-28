/** Staff dashboard figures (A14). Sales are shown in PKR; GBP orders are converted at the rate locked on the order. */
import { db } from './db';
import { getRules } from './rules';

export async function dashboardStats() {
  const d = await db(); const rules = await getRules(); const m = rules.fxMarginMultiplier;
  const toPkr = (col: string) => `case when o.currency = 'GBP' then (${col}) / ${m}::numeric * o.pkr_per_gbp else (${col}) end`;
  const live = `o.status not in ('cancelled','returned_to_sender','refunded')`;

  const awaiting = (await d.query<any>(
    `select o.order_no, o.placed_at, o.confirm_deadline, o.total, o.currency, o.payment_method, o.contact_name,
            (select count(*)::int from contact_attempts c where c.order_id = o.id) attempts
     from orders o where o.status = 'awaiting_confirmation' order by o.confirm_deadline asc`)).rows;
  const byStatus = (await d.query<any>(`select status, count(*)::int n from orders group by 1 order by 2 desc`)).rows;
  const byCategory = (await d.query<any>(
    `select c.name, round(sum(${toPkr('oi.line_total - oi.discount_alloc')})::numeric, 2)::float as sales, sum(oi.qty)::int units
     from order_items oi join orders o on o.id = oi.order_id join products p on p.id = oi.product_id join categories c on c.id = p.category_id
     where ${live} group by 1 order by 2 desc`)).rows;
  const daily = (await d.query<any>(
    `select to_char(g.day, 'DD Mon') label, g.day::text iso,
            coalesce((select round(sum(${toPkr('o.goods_total')})::numeric, 2) from orders o
                      where ${live} and (o.placed_at at time zone 'Asia/Karachi')::date = g.day), 0)::float as sales,
            (select count(*)::int from orders o where ${live} and (o.placed_at at time zone 'Asia/Karachi')::date = g.day) as orders
     from generate_series(((now() at time zone 'Asia/Karachi')::date - 13), (now() at time zone 'Asia/Karachi')::date, interval '1 day') as g(day)
     order by g.day`)).rows;
  const today = daily[daily.length - 1]?.sales ?? 0;
  const week = daily.slice(-7).reduce((a, r) => a + r.sales, 0);
  const top = (await d.query<any>(
    `select p.name, p.code, sum(oi.qty)::int units, round(sum(${toPkr('oi.line_total - oi.discount_alloc')})::numeric, 2)::float revenue
     from order_items oi join orders o on o.id = oi.order_id join products p on p.id = oi.product_id
     where ${live} group by 1, 2 order by 3 desc, 4 desc limit 10`)).rows;
  const low = (await d.query<any>(
    `select v.id, v.sku, p.name, v.size, v.colour, greatest(v.stock_on_hand - v.stock_reserved, 0) avail, v.stock_on_hand, v.stock_reserved
     from variants v join products p on p.id = v.product_id where v.status = 'active' and p.status = 'active' and (v.stock_on_hand - v.stock_reserved) <= $1
     order by avail asc, p.name limit 12`, [rules.lowStockThreshold])).rows;
  const lowCount = (await d.query<any>(
    `select count(*)::int n from variants v join products p on p.id = v.product_id where v.status = 'active' and p.status = 'active' and (v.stock_on_hand - v.stock_reserved) <= $1`, [rules.lowStockThreshold])).rows[0].n;
  const stages = (await d.query<any>(
    `select to_status status, round(avg(extract(epoch from (next_at - created_at)) / 3600)::numeric, 1)::float hours, count(*)::int n from (
       select to_status, created_at, lead(created_at) over (partition by order_id order by created_at, id) next_at
       from order_status_history where from_status is distinct from to_status) t
     where next_at is not null and to_status in ('awaiting_confirmation','confirmed','picking_packing','dispatched','out_for_delivery')
     group by 1`)).rows;
  const cc = (await d.query<any>(
    `select count(*) filter (where status = 'cancelled')::int cancelled,
            count(*) filter (where status <> 'cancelled' and status <> 'awaiting_confirmation' and confirmed_at is not null)::int confirmed
     from orders`)).rows[0];
  const resolved = cc.cancelled + cc.confirmed;
  return {
    awaiting, byStatus, byCategory, daily, today, week, top, low, lowCount, stages,
    confirmedPct: resolved ? Math.round((cc.confirmed / resolved) * 1000) / 10 : 0,
    cancelledPct: resolved ? Math.round((cc.cancelled / resolved) * 1000) / 10 : 0,
    totalOrders: byStatus.reduce((a: number, r: any) => a + r.n, 0),
    threshold: rules.lowStockThreshold,
  };
}
