import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif" };

/** Serves product photos from public/products, including ones downloaded after the server started. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const name = decodeURIComponent(file);
  const type = TYPES[path.extname(name).toLowerCase()];
  if (!type || !/^[A-Za-z0-9._ -]+$/.test(name) || name.includes("..")) return new NextResponse("Not found", { status: 404 });
  try {
    const buf = await fs.promises.readFile(path.join(process.cwd(), "public", "products", name));
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400", "X-Content-Type-Options": "nosniff" } });
  } catch { return new NextResponse("Not found", { status: 404 }); }
}
