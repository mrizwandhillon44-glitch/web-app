import { CUSTOMER_TEXT, TIMELINE, type OrderStatus } from "@/lib/orderFlow";
import { fmtDate } from "@/lib/util";

/** Customer-visible tracking timeline (A11). Internal staff notes are never shown; only tracking and failure reasons. */
export default function OrderTimeline({ order }: { order: any }) {
  const hist = (order.history as any[]).filter((h) => h.from_status !== h.to_status);
  const note = (h: any) => {
    if (h.to_status === "dispatched" && order.tracking_no) return `${order.courier} · tracking ${order.tracking_no}`;
    if (h.to_status === "not_delivered") return h.note?.replace(/^Attempt \d+ failed: /, "Reason: ") ?? null;
    if (h.to_status === "cancelled") return order.cancel_reason;
    return null;
  };
  const status = order.status as OrderStatus;
  const idx = TIMELINE.indexOf(status);
  const upcoming = idx >= 0 && status !== "delivered" ? TIMELINE.slice(idx + 1) : [];
  return (
    <ol className="timeline" aria-label="Order progress">
      {hist.map((h, i) => {
        const last = i === hist.length - 1 && upcoming.length >= 0 && !["delivered", "refunded"].includes(status) && !["cancelled", "returned_to_sender"].includes(h.to_status);
        const bad = ["cancelled", "not_delivered", "returned_to_sender"].includes(h.to_status);
        return (
          <li key={h.id} className={`tl ${bad ? "bad" : last ? "now" : "done"}`}>
            <h4>{CUSTOMER_TEXT[h.to_status as OrderStatus] ?? h.to_status}</h4>
            <div className="t">{fmtDate(h.created_at)}</div>
            {note(h) && <p>{note(h)}</p>}
          </li>
        );
      })}
      {upcoming.map((s) => <li key={s} className="tl"><h4 style={{ color: "var(--muted)", fontWeight: 500 }}>{CUSTOMER_TEXT[s]}</h4></li>)}
    </ol>
  );
}
