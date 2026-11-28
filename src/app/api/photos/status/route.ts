import { NextResponse } from "next/server";
import { ensurePhotos } from "@/lib/photoFetch";

export const dynamic = "force-dynamic";
/** Progress of the background photo download. Calling it also starts the download if it has not started yet. */
export async function GET() {
  const s = ensurePhotos();
  return NextResponse.json({ state: s.state, enabled: s.enabled, saved: s.saved, total: s.total, message: s.message }, { headers: { "Cache-Control": "no-store" } });
}
