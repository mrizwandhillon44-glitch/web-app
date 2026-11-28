"use client";
import { useEffect, useState } from "react";

/** Time left until a deadline. `precise` shows mm:ss (rate lock); otherwise "3h 12m left". */
export default function Countdown({ deadline, precise, onExpire, prefix }: { deadline: string; precise?: boolean; onExpire?: () => void; prefix?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), precise ? 1000 : 20000);
    return () => clearInterval(t);
  }, [precise]);
  const ms = new Date(deadline).getTime() - (now ?? new Date(deadline).getTime() - 1);
  useEffect(() => { if (now !== null && ms <= 0 && onExpire) onExpire(); }, [now, ms, onExpire]);
  if (now === null) return <span className="countdown">&nbsp;</span>;
  if (ms <= 0) return <span className="countdown timer-badge crit">{precise ? "Expired" : "Overdue"}</span>;
  const h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4), s = Math.floor((ms % 6e4) / 1000);
  const text = precise ? `${String(Math.floor(ms / 6e4)).padStart(2, "0")}:${String(s).padStart(2, "0")}` : h > 0 ? `${h}h ${m}m left` : `${m}m left`;
  const crit = precise ? ms < 5 * 6e4 : ms < 3 * 3.6e6;
  return <span className={`countdown timer-badge${crit ? " crit" : ""}`}>{prefix}{text}</span>;
}
