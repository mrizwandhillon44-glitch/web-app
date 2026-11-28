import { route, json, bad } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { requestReturn } from "@/lib/orders";
export const POST = route(async (req, { params }) => {
  const u = await requireUser();
  const b = await json(req);
  if (!["faulty", "incorrect", "size", "changed_mind", "other"].includes(b.reasonCode)) throw bad("Choose a reason for the return", { reasonCode: "Choose a reason" });
  if (b.reasonCode === "other" && !String(b.reasonText ?? "").trim()) throw bad("Tell us a little more about the reason", { reasonText: "Required" });
  await requestReturn(u, (await params).orderNo, {
    items: (Array.isArray(b.items) ? b.items : []).map((i: any) => ({ orderItemId: Number(i.orderItemId), qty: Math.floor(Number(i.qty)) })),
    reasonCode: b.reasonCode, reasonText: String(b.reasonText ?? "").slice(0, 500), saleResolution: b.saleResolution === "exchange" ? "exchange" : "store_credit",
  });
  return { ok: true };
});
