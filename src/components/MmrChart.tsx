import type { RatingPoint } from "@/lib/mmr";

/** Small line chart of a player's MMR after each rated match, starting at 1000. */
export function MmrChart({ points, label }: { points: RatingPoint[]; label: string }) {
  if (points.length < 2) return null;
  const values = [1000, ...points.map((p) => p.mmrAfter)];
  const w = 320;
  const h = 80;
  const pad = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 20);
  const x = (i: number) => pad + (i * (w - 2 * pad)) / (values.length - 1);
  const y = (v: number) => h - pad - ((v - min) * (h - 2 * pad)) / span;
  const path = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;
  return (
    <svg className="mmrchart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${label}: ${values[0]} → ${values[last]}`}>
      {min <= 1000 && max >= 1000 ? <line x1={pad} x2={w - pad} y1={y(1000)} y2={y(1000)} className="base" /> : null}
      <path d={path} className="line" />
      <circle cx={x(last)} cy={y(values[last])} r={4} className="dot" />
    </svg>
  );
}
