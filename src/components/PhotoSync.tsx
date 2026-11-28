"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Real-time photos: asks the server for the progress of the background photo download (which also starts it) and
 * refreshes the page data as new photos arrive, so photos appear on screen without a manual reload.
 * Nothing is shown to visitors; download problems are only written to the server console.
 */
export default function PhotoSync() {
  const router = useRouter();
  const last = useRef(0);
  useEffect(() => {
    let stop = false, timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      let again = false;
      try {
        const s = await (await fetch("/api/photos/status", { cache: "no-store" })).json();
        if (s.saved > last.current) { last.current = s.saved; router.refresh(); }
        again = s.state === "running";
      } catch { /* offline: ignore */ }
      if (!stop && again) timer = setTimeout(tick, 4000);
    };
    void tick();
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [router]);
  return null;
}
