"use client";
import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { photoChain } from "@/lib/photoUrls";

interface Props { imageUrl?: string | null; sub: string; name?: string; seed?: string; view?: number; label?: string; colour?: string }

/**
 * Always a real photograph: the product's own/downloaded photo first, then a keyword-matched real photo,
 * and only if every source fails a neutral placeholder (never an illustration).
 */
export function ProductImage({ imageUrl, sub, name = "", seed = "", view = 0, label }: Props) {
  const urls = [imageUrl, ...photoChain(sub, seed || name, view)].filter((u): u is string => !!u);
  const [idx, setIdx] = useState(0);
  const ref = useRef<HTMLImageElement>(null);
  const key = urls.join("|");
  useEffect(() => { setIdx(0); }, [key]);
  // A server-rendered <img> can fail before React attaches onError, so check once hydrated.
  useEffect(() => { const el = ref.current; if (el && el.complete && el.naturalWidth === 0) setIdx((i) => i + 1); }, [idx, key]);
  const src = urls[idx];
  // A source that neither loads nor errors (slow/blocked host) is skipped after 7 seconds.
  useEffect(() => { const t = setTimeout(() => { const el = ref.current; if (el && !(el.complete && el.naturalWidth > 0)) setIdx((i) => i + 1); }, 7000); return () => clearTimeout(t); }, [idx, key]);
  if (!src) return <div className="art photo-ph" role="img" aria-label={label ?? name}><ImageIcon size={28} aria-hidden="true" /></div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} key={src} src={src} alt={label ?? name} className="art" style={{ objectFit: "cover", width: "100%", height: "100%" }} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setIdx((i) => i + 1)} />;
}
export default ProductImage;
