"use client";
import { useEffect } from "react";
import { backupCart, getGuestCart, reportClientError } from "@/lib/apiClient";

/** Graceful failure: show a friendly page, cache the visitor's cart locally, and send diagnostics to the server (queued if offline). */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    try { backupCart(getGuestCart()); } catch { /* ignore */ }
    void reportClientError(error.message, error.stack, { digest: error.digest });
  }, [error]);
  return (
    <main id="main" className="section"><div className="container center-text" style={{ maxWidth: 560 }}>
      <p className="eyebrow">Something went wrong</p><h1 className="h1 mt-1">Sorry, we hit a problem</h1>
      <p className="muted mt-2">It was our fault, not yours. Your bag has been saved on this device and the problem has been logged for our team.{error.digest && <> Reference: <span className="mono">{error.digest}</span></>}</p>
      <div className="row center wrap mt-3"><button className="btn btn-dark" onClick={reset}>Try again</button><a href="/" className="btn btn-soft">Go home</a></div>
    </div></main>
  );
}
