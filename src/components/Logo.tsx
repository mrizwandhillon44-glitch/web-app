import { useId } from "react";

/** Maison Sole logo: a lowercase "m" built from two arches (white + terracotta) in a rounded square, plus a two-weight wordmark. */
export function LogoMark({ size = 38 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Maison Sole logo" focusable="false">
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#222a33" /><stop offset="1" stopColor="#0d1014" /></linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f08a5d" /><stop offset="1" stopColor="#c4552f" /></linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill={`url(#${id}a)`} />
      <rect x=".5" y=".5" width="47" height="47" rx="13.5" fill="none" stroke="rgba(255,255,255,.14)" />
      <path d="M11.5 32.5V22a6.25 6.25 0 0 1 12.5 0V32.5" fill="none" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 32.5V22a6.25 6.25 0 0 1 12.5 0V32.5" fill="none" stroke={`url(#${id}b)`} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Logo({ tagline, size = 38 }: { tagline?: string; size?: number }) {
  return (
    <span className="brand-lockup">
      <LogoMark size={size} />
      <span className="brand-text"><span className="w1">Maison</span><span className="w2">Sole</span>{tagline && <small>{tagline}</small>}</span>
    </span>
  );
}
