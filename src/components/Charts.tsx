import { fmt } from "@/lib/money";

/** Responsive SVG column chart (no chart library needed). */
export function Columns({ data, label, money }: { data: { label: string; value: number; sub?: number }[]; label: string; money?: boolean }) {
  const W = 640, H = 230, L = 46, B = 28, T = 14;
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); const m = Math.ceil(max / p); return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; })();
  const bw = (W - L) / data.length;
  const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(Math.round(n)));
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={label}>
        {[0, 0.5, 1].map((t) => { const y = T + (H - T - B) * (1 - t); return <g key={t}><line x1={L} x2={W} y1={y} y2={y} stroke="#e7e2da" /><text x={L - 6} y={y + 3} textAnchor="end">{short(nice * t)}</text></g>; })}
        {data.map((d, i) => { const h = ((H - T - B) * d.value) / nice; const x = L + i * bw + bw * 0.18; return (
          <g key={i}><rect x={x} y={H - B - h} width={bw * 0.64} height={Math.max(h, d.value > 0 ? 2 : 0)} rx="3" fill="#0d1014"><title>{`${d.label}: ${money ? fmt(d.value, "PKR") : d.value}`}</title></rect>
            {(data.length <= 8 || i % 2 === 0) && <text x={x + bw * 0.32} y={H - 10} textAnchor="middle">{d.label}</text>}</g>); })}
      </svg>
    </figure>
  );
}

export function HBars({ data, money }: { data: { label: string; value: number; display?: string }[]; money?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return <div>{data.map((d) => <div key={d.label} className="bar-row"><span className="break">{d.label}</span><div className="bar-track" aria-hidden="true"><div className="bar-fill" style={{ width: `${(d.value / max) * 100}%` }} /></div><span className="right bold">{d.display ?? (money ? fmt(d.value, "PKR") : d.value)}</span></div>)}</div>;
}
