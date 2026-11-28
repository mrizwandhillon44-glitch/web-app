"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/apiClient";
import { Note } from "./ui";
export default function VerifyClient({ token }: { token: string }) {
  const [state, setState] = useState<"working" | "ok" | "bad">(token ? "working" : "bad"); const [msg, setMsg] = useState(token ? "" : "This link is missing its token.");
  useEffect(() => { if (!token) return; api("/api/auth/verify", { body: { token } }).then(() => setState("ok")).catch((e) => { setMsg(e instanceof ApiError ? e.message : "Could not verify"); setState("bad"); }); }, [token]);
  if (state === "working") return <p className="muted"><span className="spinner" /> Verifying…</p>;
  if (state === "ok") return <div className="col"><Note kind="ok">Your email address is verified. You can now place orders.</Note><Link className="btn btn-dark btn-lg" href="/checkout">Continue to checkout</Link><Link className="link sm" href="/shop">Keep shopping</Link></div>;
  return <div className="col"><Note kind="danger">{msg}</Note><Link className="btn btn-soft" href="/account">Go to my account to request a new link</Link></div>;
}
