import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { tokeniseCard } from "@/lib/payments";
/** SANDBOX tokenisation - the card number and CVC are validated and discarded; only a token + last four digits are returned. */
export const POST = route(async (req) => {
  await requireUser();
  const b = await json(req);
  return tokeniseCard({ number: String(b.number ?? ""), expMonth: Number(b.expMonth), expYear: Number(b.expYear), cvc: String(b.cvc ?? ""), name: String(b.name ?? "") });
});
