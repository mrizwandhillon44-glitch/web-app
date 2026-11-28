"use client";
import { useEffect, useRef, useState } from "react";

/** Full-bleed photo that hides itself (showing the gradient behind) if it cannot load. */
export default function PhotoBg({ src, className }: { src: string; className?: string }) {
  const [bad, setBad] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => { const el = ref.current; if (el && el.complete && el.naturalWidth === 0) setBad(true); }, [src]);
  if (bad) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={src} alt="" className={className} onError={() => setBad(true)} fetchPriority="high" decoding="async" />;
}
