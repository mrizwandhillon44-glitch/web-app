import { route, json } from "@/lib/api";
import { NextResponse } from "next/server";
export const POST = route(async (req) => {
  const { currency } = await json(req);
  const res = NextResponse.json({ ok: true });
  res.cookies.set("ms_cur", currency === "GBP" ? "GBP" : "PKR", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return res;
});
