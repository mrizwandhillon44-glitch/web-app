/**
 * Product illustrations. Each sub-category has a drawn silhouette that is recoloured per variant, so the picture
 * always matches the selected colour swatch, never breaks (no external images) and loads instantly.
 * An administrator can still set a photo URL on a product; ProductImage falls back to this art when none is set.
 */
import type { ReactNode } from 'react';

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
}
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b);
  const x = (p: number, q: number) => clamp(p + (q - p) * t).toString(16).padStart(2, '0');
  return `#${x(r1, r2)}${x(g1, g2)}${x(b1, b2)}`;
}
const hash = (s: string) => { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h; };
const INK = 'rgba(13,16,20,.55)';
const GOLD = '#c9a24d';

interface Palette { c: string; d: string; dd: string; l: string }

function shapes(sub: string, name: string, p: Palette, seed: number): ReactNode {
  const { c, d, dd, l } = p;
  switch (sub) {
    case 'heels':
    case 'bridal-formal': {
      const stiletto = sub === 'heels' && seed % 2 === 1;
      const bridal = sub === 'bridal-formal';
      return (
        <g>
          <path d="M72 252 C70 214 74 184 86 160 C92 148 106 146 114 156 C152 205 192 222 252 226 C302 229 340 240 354 256 C358 262 354 268 346 268 L122 268 C94 268 74 262 72 252 Z" fill={c} />
          <path d="M72 252 C70 214 74 184 86 160 C92 148 106 146 114 156 C152 205 192 222 252 226" fill="none" stroke={l} strokeWidth="3" opacity=".7" />
          {stiletto
            ? <path d="M84 262 L112 262 L96 326 L88 326 Z" fill={dd} />
            : <path d="M80 262 L124 262 L116 324 L84 324 Z" fill={d} />}
          <path d="M120 270 L348 268" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          {bridal && (
            <g>
              <path d="M96 200 C112 186 136 200 140 230" fill="none" stroke={d} strokeWidth="7" strokeLinecap="round" />
              {[[250, 232], [276, 236], [300, 242], [322, 250], [226, 226]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6" fill="#fff" stroke="rgba(0,0,0,.18)" />)}
              <circle cx="132" cy="196" r="7" fill="#fff" stroke="rgba(0,0,0,.18)" />
            </g>
          )}
          <ellipse cx="270" cy="244" rx="52" ry="7" fill="#fff" opacity=".16" />
        </g>
      );
    }
    case 'flats':
      return (
        <g>
          <path d="M70 272 C70 248 90 238 112 240 C150 242 172 252 216 250 C262 248 300 238 332 248 C352 255 358 272 346 280 L100 284 C80 284 70 282 70 272 Z" fill={c} />
          <path d="M116 244 C150 238 190 246 218 250" fill="none" stroke={d} strokeWidth="5" strokeLinecap="round" />
          <path d="M290 246 l16 -12 l4 20 z M290 246 l-16 -12 l-4 20 z" fill={d} />
          <circle cx="290" cy="246" r="6" fill={dd} />
          <path d="M74 284 L346 280" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="240" cy="262" rx="60" ry="6" fill="#fff" opacity=".15" />
        </g>
      );
    case 'sandals':
      return (
        <g>
          <path d="M70 288 C70 278 80 272 96 272 L330 262 C350 262 358 276 346 286 L96 298 C80 298 70 296 70 288 Z" fill={dd} />
          <path d="M72 280 L340 268" stroke={l} strokeWidth="3" opacity=".5" />
          <path d="M138 274 C148 222 196 214 206 268" fill="none" stroke={c} strokeWidth="16" strokeLinecap="round" />
          <path d="M214 268 C224 218 270 208 280 264" fill="none" stroke={c} strokeWidth="16" strokeLinecap="round" />
          <path d="M98 272 C84 232 96 190 124 174" fill="none" stroke={c} strokeWidth="14" strokeLinecap="round" />
          <circle cx="126" cy="176" r="8" fill={GOLD} />
          {/(crystal|embell)/i.test(name) && [[160, 232], [184, 226], [238, 228], [262, 232]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="#fff" stroke="rgba(0,0,0,.2)" />)}
        </g>
      );
    case 'sneakers':
      return (
        <g>
          <path d="M62 288 L352 288 C362 288 364 302 354 308 L72 308 C60 308 56 294 62 288 Z" fill="#f4efe6" stroke="rgba(0,0,0,.12)" />
          <path d="M70 288 C68 238 76 198 96 180 C108 170 124 172 134 184 C150 204 176 208 200 198 C232 188 264 216 302 242 C332 260 354 264 354 288 Z" fill={c} />
          <path d="M302 242 C332 260 354 264 354 288 L288 288 C290 270 298 252 302 242 Z" fill={l} opacity=".85" />
          <path d="M80 262 C150 250 230 262 340 276" fill="none" stroke={d} strokeWidth="6" strokeLinecap="round" opacity=".7" />
          {[0, 1, 2, 3].map((i) => <path key={i} d={`M${158 + i * 20} ${206 + i * 6} l16 -9`} stroke="#fff" strokeWidth="5" strokeLinecap="round" />)}
          <path d="M104 190 C112 232 116 262 114 288" fill="none" stroke={d} strokeWidth="4" opacity=".5" />
        </g>
      );
    case 'boots':
      return (
        <g>
          <path d="M94 110 L174 110 L180 196 C210 214 254 220 302 230 C336 238 354 252 356 274 L356 292 L86 292 Z" fill={c} />
          <path d="M94 110 L174 110" stroke={l} strokeWidth="9" strokeLinecap="round" opacity=".8" />
          <path d="M102 124 L108 274" stroke={d} strokeWidth="3" strokeDasharray="7 6" opacity=".7" />
          <path d="M86 292 L146 292 L138 330 L88 330 Z" fill={dd} />
          <path d="M146 292 L356 292" stroke={INK} strokeWidth="6" strokeLinecap="round" />
          <path d="M120 130 C150 126 160 150 156 190" fill="none" stroke="#fff" strokeWidth="6" opacity=".12" strokeLinecap="round" />
          {/knee/i.test(name) && <path d="M94 110 L96 60 L172 60 L174 110 Z" fill={c} />}
        </g>
      );
    case 'tote':
      return (
        <g>
          <path d="M140 176 C140 80 260 80 260 176" fill="none" stroke={d} strokeWidth="13" strokeLinecap="round" />
          <path d="M96 172 L304 172 L324 324 L76 324 Z" fill={c} />
          <path d="M96 172 L304 172 L306 196 L94 196 Z" fill={d} opacity=".55" />
          <rect x="148" y="236" width="104" height="62" rx="8" fill="none" stroke={d} strokeWidth="4" />
          <path d="M104 210 L296 210" stroke={l} strokeWidth="2.5" strokeDasharray="6 6" opacity=".7" />
          <circle cx="200" cy="266" r="6" fill={GOLD} />
        </g>
      );
    case 'clutch':
      return (
        <g>
          <path d="M72 206 C84 120 316 120 328 206" fill="none" stroke={GOLD} strokeWidth="4" strokeDasharray="1 7" strokeLinecap="round" />
          <rect x="68" y="190" width="264" height="124" rx="20" fill={c} />
          <path d="M68 212 C68 190 82 190 92 190 L308 190 C318 190 332 190 332 212 L332 240 C236 276 164 276 68 240 Z" fill={l} opacity=".8" />
          <circle cx="200" cy="262" r="10" fill={GOLD} stroke="rgba(0,0,0,.2)" />
          {/bead/i.test(name) && Array.from({ length: 14 }).map((_, i) => <circle key={i} cx={96 + i * 16} cy={286 - (i % 2) * 6} r="4" fill="#fff" opacity=".7" />)}
        </g>
      );
    case 'shoulder':
      return (
        <g>
          <path d="M150 168 C150 70 250 70 250 168" fill="none" stroke={d} strokeWidth="13" strokeLinecap="round" />
          <path d="M112 196 C112 172 126 166 142 166 L258 166 C274 166 288 172 288 196 L298 300 C298 318 286 326 268 326 L132 326 C114 326 102 318 102 300 Z" fill={c} />
          <path d="M108 206 L292 206 L200 262 Z" fill={d} opacity=".5" />
          {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${120 + i * 34} 276 l30 -34`} stroke={l} strokeWidth="2" opacity=".45" />)}
          <circle cx="200" cy="262" r="8" fill={GOLD} />
        </g>
      );
    case 'crossbody':
      return (
        <g>
          <path d="M128 226 C48 40 352 40 272 226" fill="none" stroke={d} strokeWidth="8" strokeLinecap="round" />
          <rect x="116" y="220" width="168" height="104" rx="18" fill={c} />
          <path d="M116 244 C116 222 128 220 138 220 L262 220 C272 220 284 222 284 244 L284 262 C220 296 180 296 116 262 Z" fill={l} opacity=".8" />
          <circle cx="200" cy="280" r="9" fill={GOLD} />
        </g>
      );
    case 'backpack':
      return (
        <g>
          <path d="M112 190 C78 230 80 290 114 316" fill="none" stroke={d} strokeWidth="13" strokeLinecap="round" />
          <path d="M288 190 C322 230 320 290 286 316" fill="none" stroke={d} strokeWidth="13" strokeLinecap="round" />
          <path d="M176 118 C176 90 224 90 224 118" fill="none" stroke={d} strokeWidth="11" strokeLinecap="round" />
          <rect x="108" y="116" width="184" height="214" rx="56" fill={c} />
          <rect x="134" y="232" width="132" height="82" rx="18" fill={d} opacity=".7" />
          <path d="M134 254 H266" stroke={l} strokeWidth="3" opacity=".7" />
          <circle cx="250" cy="254" r="5" fill={GOLD} />
          <path d="M150 140 C200 126 250 140 250 140" fill="none" stroke="#fff" strokeWidth="5" opacity=".14" strokeLinecap="round" />
        </g>
      );
    case 'wallets':
      return (
        <g>
          <rect x="128" y="132" width="96" height="30" rx="6" fill={l} />
          <rect x="150" y="124" width="96" height="30" rx="6" fill={mix(l, '#ffffff', .4)} />
          <rect x="94" y="150" width="212" height="158" rx="18" fill={c} />
          <path d="M94 182 L306 182" stroke={d} strokeWidth="3" opacity=".7" />
          <rect x="262" y="214" width="44" height="46" rx="10" fill={d} />
          <circle cx="284" cy="237" r="6" fill={GOLD} />
          <rect x="106" y="162" width="188" height="134" rx="12" fill="none" stroke={l} strokeWidth="2" strokeDasharray="5 5" opacity=".6" />
        </g>
      );
    case 'belts':
      return (
        <g>
          <ellipse cx="200" cy="212" rx="136" ry="84" fill="none" stroke={c} strokeWidth="28" />
          <ellipse cx="200" cy="212" rx="136" ry="84" fill="none" stroke={l} strokeWidth="2.5" strokeDasharray="8 7" opacity=".5" transform="translate(0 -9)" />
          {[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={176 + i * 16} cy="296" r="3.5" fill={dd} />)}
          <rect x="168" y="114" width="64" height="48" rx="7" fill="none" stroke={GOLD} strokeWidth="9" />
          <path d="M200 120 L200 178" stroke={GOLD} strokeWidth="6" strokeLinecap="round" />
        </g>
      );
    case 'sunglasses':
      return (
        <g>
          <path d="M44 186 L72 176 M356 186 L328 176" stroke={dd} strokeWidth="9" strokeLinecap="round" />
          <path d="M72 178 C72 168 84 164 100 166 L170 176 C186 178 188 198 180 216 C168 244 122 248 102 236 C82 222 72 200 72 178 Z" fill={c} />
          <path d="M328 178 C328 168 316 164 300 166 L230 176 C214 178 212 198 220 216 C232 244 278 248 298 236 C318 222 328 200 328 178 Z" fill={c} />
          <path d="M180 190 C192 182 208 182 220 190" fill="none" stroke={dd} strokeWidth="7" strokeLinecap="round" />
          <path d="M96 188 C110 184 140 192 150 204" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".35" />
          <path d="M304 188 C290 184 260 192 250 204" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".35" />
        </g>
      );
    case 'scarves':
      return (
        <g>
          <path d="M70 130 C130 90 190 170 250 130 C290 106 330 120 340 150 L300 300 C270 290 240 316 200 296 C160 276 120 310 80 290 Z" fill={c} />
          <path d="M70 130 C130 90 190 170 250 130 C290 106 330 120 340 150" fill="none" stroke={l} strokeWidth="3" opacity=".6" />
          {Array.from({ length: 7 }).map((_, i) => <circle key={i} cx={110 + i * 30} cy={170 + ((i * 37) % 70)} r="9" fill={l} opacity=".55" />)}
          {Array.from({ length: 5 }).map((_, i) => <path key={i} d={`M${304 - i * 5} ${296 + i * 3} l-6 30`} stroke={d} strokeWidth="3" strokeLinecap="round" />)}
        </g>
      );
    case 'jewellery':
      if (/earring/i.test(name)) {
        return (
          <g>
            {[150, 250].map((x) => (
              <g key={x}>
                <circle cx={x} cy="110" r="8" fill={GOLD} />
                <path d={`M${x} 118 L${x} 170`} stroke={GOLD} strokeWidth="4" />
                <circle cx={x} cy="204" r="34" fill="#f6f1e7" stroke="rgba(0,0,0,.15)" strokeWidth="2" />
                <ellipse cx={x - 10} cy="192" rx="10" ry="6" fill="#fff" opacity=".8" />
                <path d={`M${x - 22} 172 L${x + 22} 172`} stroke={c} strokeWidth="6" strokeLinecap="round" />
              </g>
            ))}
          </g>
        );
      }
      if (/(cuff|bracelet)/i.test(name)) {
        return (
          <g>
            <path d="M104 200 C100 130 300 130 296 200 C294 262 106 262 104 200 Z" fill="none" stroke={c} strokeWidth="26" strokeLinecap="round" strokeDasharray="590 50" />
            <path d="M120 190 C130 150 270 150 280 190" fill="none" stroke="#fff" strokeWidth="4" opacity=".45" strokeLinecap="round" />
            <circle cx="200" cy="262" r="9" fill={l} stroke="rgba(0,0,0,.2)" />
          </g>
        );
      }
      return (
        <g>
          <path d="M92 110 C100 280 300 280 308 110" fill="none" stroke={c} strokeWidth="5" strokeLinecap="round" />
          <path d="M120 110 C130 232 270 232 280 110" fill="none" stroke={l} strokeWidth="4" strokeLinecap="round" />
          <circle cx="200" cy="262" r="16" fill={c} stroke="rgba(0,0,0,.2)" /><circle cx="200" cy="262" r="6" fill="#fff" opacity=".7" />
        </g>
      );
    case 'shoe-care':
      return (
        <g>
          <ellipse cx="140" cy="290" rx="62" ry="16" fill={d} />
          <rect x="78" y="226" width="124" height="64" fill={c} />
          <ellipse cx="140" cy="226" rx="62" ry="16" fill={l} />
          <ellipse cx="140" cy="224" rx="40" ry="9" fill={d} opacity=".5" />
          <rect x="228" y="150" width="82" height="150" rx="12" fill={mix(c, '#ffffff', .15)} stroke="rgba(0,0,0,.2)" />
          <rect x="248" y="122" width="42" height="34" rx="6" fill={dd} />
          <rect x="238" y="196" width="62" height="56" rx="6" fill="#fff" opacity=".85" />
          <path d="M246 212 h46 M246 224 h34 M246 236 h40" stroke={d} strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    default:
      return <rect x="120" y="140" width="160" height="140" rx="20" fill={c} />;
  }
}

interface Props {
  sub: string; name?: string; colour: string; view?: 0 | 1 | 2; label?: string; seed?: string;
}

export default function ProductArt({ sub, name = '', colour, view = 0, label, seed = '' }: Props) {
  const c = colour || '#8a8f98';
  const p: Palette = { c, d: mix(c, '#000000', 0.28), dd: mix(c, '#000000', 0.5), l: mix(c, '#ffffff', 0.45) };
  const bgA = mix(c, '#f1e9de', 0.86), bgB = mix(c, '#e6dccd', 0.8);
  const id = `art${hash(sub + c + view + seed)}`;
  const vb = view === 1 ? '95 95 210 210' : '0 0 400 400';
  const body = shapes(sub, name, p, hash(seed || name));
  const k = ({ jewellery: 1.3, sunglasses: 1.22, 'shoe-care': 1.12, belts: 1.05, wallets: 1.15, scarves: 1.1 } as Record<string, number>)[sub] ?? 1.12;
  const fit = `translate(200 232) scale(${k}) translate(-200 -232)`;
  return (
    <svg viewBox={vb} className="art" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid slice" focusable="false">
      <defs>
        <radialGradient id={`${id}b`} cx="50%" cy="38%" r="75%"><stop offset="0" stopColor={bgA} /><stop offset="1" stopColor={bgB} /></radialGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset=".55" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".12" /></linearGradient>
        <filter id={`${id}f`} x="-10%" y="-10%" width="130%" height="130%"><feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#0d1014" floodOpacity=".18" /></filter>
      </defs>
      <rect x="-20" y="-20" width="440" height="440" fill={`url(#${id}b)`} />
      {view === 2 && <circle cx="200" cy="200" r="150" fill="#fff" opacity=".35" />}
      <g transform={fit}>
        <ellipse cx="200" cy="338" rx="132" ry="13" fill="#0d1014" opacity=".1" />
        <g transform={view === 2 ? 'rotate(-8 200 200) translate(8 -6) scale(.94)' : undefined}>
          <g filter={`url(#${id}f)`}>{body}</g>
          <g style={{ mixBlendMode: 'soft-light' }}>{body}</g>
        </g>
      </g>
      <rect x="-20" y="-20" width="440" height="440" fill={`url(#${id}s)`} opacity=".5" />
    </svg>
  );
}
