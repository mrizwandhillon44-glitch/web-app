/**
 * Notifications (A10, A11). Every message is stored in the `notifications` table, so there is a
 * complete audit trail and the staff "outbox" page can show exactly what customers were sent.
 * To deliver for real, plug an email/SMS provider into `deliver()` (e.g. Resend, Twilio).
 */
import type { Queryable } from './db';

async function deliver(_channel: 'email' | 'sms', _to: string, _subject: string | null, _body: string) {
  // Provider hook. Left as a no-op: messages are recorded with status 'sent' (simulated delivery).
}

export async function notifyCustomer(q: Queryable, p: {
  userId: number; email: string; mobile: string; orderNo?: string; subject: string; body: string;
}) {
  await deliver('email', p.email, p.subject, p.body);
  await deliver('sms', p.mobile, null, p.body);
  await q.query(
    `insert into notifications(audience,user_id,channel,recipient,subject,body,order_no) values
     ('customer',$1,'email',$2,$3,$4,$5), ('customer',$1,'sms',$6,null,$7,$5)`,
    [p.userId, p.email, p.subject, p.body, p.orderNo ?? null, p.mobile, p.body.length > 160 ? p.body.slice(0, 157) + '...' : p.body],
  );
}

export async function notifyStaff(q: Queryable, p: { subject: string; body: string; orderNo?: string }) {
  await q.query(
    `insert into notifications(audience,channel,subject,body,order_no) values ('staff','in_app',$1,$2,$3)`,
    [p.subject, p.body, p.orderNo ?? null],
  );
}
