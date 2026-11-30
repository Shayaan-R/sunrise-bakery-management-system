"use client";

import { useState } from "react";

const BAR = "#b5701f"; // single-series colour, validated for contrast on white

/** Single-series column chart with hover tooltip. Labels only the peak value to keep it readable. */
export function ColumnChart({ data, height = 200, prefix = "", suffix = "", ariaLabel }: { data: { label: string; value: number; sub?: string }[]; height?: number; prefix?: string; suffix?: string; ariaLabel: string }) {
  const format = (n: number) => `${prefix}${n.toLocaleString()}${suffix}`;
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const peak = data.findIndex((d) => d.value === max);
  const W = 640, padL = 56, padB = 22, padT = 18;
  const innerW = W - padL - 8, innerH = height - padB - padT;
  const slot = innerW / Math.max(1, data.length);
  const bw = Math.min(24, slot - 2);
  const every = Math.ceil(data.length / 10);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => {
          const y = padT + innerH - (t / max) * innerH;
          return (
            <g key={t}>
              <line x1={padL} x2={W - 8} y1={y} y2={y} stroke="#e7e5e4" strokeWidth={1} />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize={10} fill="#78716c">{format(Math.round(t))}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * innerH;
          const x = padL + i * slot + (slot - bw) / 2;
          const y = padT + innerH - h;
          const r = Math.min(4, h);
          return (
            <g key={i} onMouseEnter={() => setHover(i)}>
              <rect x={padL + i * slot} y={padT} width={slot} height={innerH} fill="transparent" />
              {h > 0 && <path d={`M${x},${padT + innerH} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${padT + innerH} Z`} fill={BAR} opacity={hover === null || hover === i ? 1 : 0.45} />}
              {i === peak && <text x={x + bw / 2} y={y - 4} textAnchor="middle" fontSize={10} fontWeight={600} fill="#44403c">{format(d.value)}</text>}
              {i % every === 0 && <text x={x + bw / 2} y={height - 6} textAnchor="middle" fontSize={10} fill="#78716c">{d.label}</text>}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-0 rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs shadow" style={{ left: `${((padL + hover * slot + slot / 2) / W) * 100}%`, transform: "translateX(-50%)" }}>
          <div className="font-semibold">{data[hover].label}</div>
          <div>{format(data[hover].value)}</div>
          {data[hover].sub && <div className="text-stone-500">{data[hover].sub}</div>}
        </div>
      )}
    </div>
  );
}

/** Ranked horizontal bars (e.g. best sellers). Every row is labelled, so no legend is needed. */
export function RankBars({ data, prefix = "", suffix = "" }: { data: { label: string; value: number; sub?: string }[]; prefix?: string; suffix?: string }) {
  const format = (n: number) => `${prefix}${n.toLocaleString()}${suffix}`;
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={d.label} title={d.sub ? `${d.label}: ${format(d.value)} · ${d.sub}` : undefined}>
          <div className="mb-1 flex justify-between text-sm"><span>{d.label}</span><span className="font-medium">{format(d.value)}</span></div>
          <div className="h-2 rounded bg-stone-100"><div className="h-2 rounded" style={{ width: `${(d.value / max) * 100}%`, background: BAR }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function PrintButton() {
  return <button type="button" className="btn-secondary print:hidden" onClick={() => window.print()}>Print / save as PDF</button>;
}
