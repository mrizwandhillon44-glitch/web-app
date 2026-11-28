"use client";
import { useEffect } from "react";
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    try { fetch("/api/log", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: error.message, stack: error.stack, route: location.pathname }), keepalive: true }).catch(() => {}); } catch { /* ignore */ }
  }, [error]);
  return (
    <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", background: "#fbf7f2", color: "#0d1014", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, padding: "1.5rem", textAlign: "center" }}>
      <div><h1>Sorry, something went wrong</h1><p style={{ color: "#675e55" }}>The problem has been logged. Please reload the page.</p><a href="/" style={{ color: "#ae4425" }}>Go to the home page</a></div>
    </body></html>
  );
}
