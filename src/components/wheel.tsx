"use client";

import Link from "next/link";
import { AREAS } from "@/lib/areas";
import { areaProgress, type Goal } from "@/lib/goals";
import { AREA_IDS } from "@/lib/schema";
import { hrefOf } from "@/lib/sections";

const C = 320;
const INNER = 118;
const OUTER = 292;
const SLICE = (2 * Math.PI) / AREA_IDS.length;
/** Rose at the top, turning to lavender at the foot and back. */
const PETALS = ["#efb8cb", "#e2b0d3", "#d0a8dc", "#bd9fe0", "#c3a4e0", "#d6acd9", "#e8b4cf"];
const PLUM = "#2b1233";

const at = (r: number, angle: number) => [C + r * Math.sin(angle), C - r * Math.cos(angle)] as const;
const point = (r: number, angle: number) => at(r, angle).map((n) => n.toFixed(2)).join(" ");
const arc = (r: number, from: number, to: number) => `M ${point(r, from)} A ${r} ${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${point(r, to)}`;

/** Parallel gaps: the outer edge gives up less angle than the inner one. */
function petalPath(from: number, to: number) {
  const gap = (r: number) => 11 / r;
  return `${arc(OUTER, from + gap(OUTER), to - gap(OUTER))} L ${point(INNER, to - gap(INNER))} A ${INNER} ${INNER} 0 0 0 ${point(INNER, from + gap(INNER))} Z`;
}

/** The way into every part of life. Seven real links, drawn as petals. */
export function Wheel({ goals, name, tagline }: { goals: Goal[]; name: string; tagline: string }) {
  const words = tagline.split(" ");
  const half = Math.ceil(words.length / 2);
  return (
    <svg viewBox="0 0 640 640" role="group" aria-label="Parts of my life" className="wheel mx-auto w-full max-w-[36rem] overflow-visible">
      <defs>
        {PETALS.map((color, i) => (
          <radialGradient key={color} id={`petal-${i}`} gradientUnits="userSpaceOnUse" cx={C} cy={C} r={OUTER}>
            <stop offset="0.35" stopColor={color} stopOpacity="0.78" />
            <stop offset="1" stopColor={color} />
          </radialGradient>
        ))}
        <radialGradient id="wheel-glow"><stop offset="0.55" stopColor="#d79ad0" stopOpacity="0.34" /><stop offset="1" stopColor="#d79ad0" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx={C} cy={C} r="350" fill="url(#wheel-glow)" aria-hidden />
      {AREA_IDS.map((id, i) => {
        const from = i * SLICE - SLICE / 2;
        const middle = from + SLICE / 2;
        const [x, y] = at((INNER + OUTER) / 2 - 2, middle);
        const progress = areaProgress(goals, id);
        const { label, short, slug } = AREAS[id];
        const rim: [number, number] = [from + 0.09, from + SLICE - 0.09];
        return (
          <g key={id} className="bloom" style={{ "--i": i } as React.CSSProperties}>
            <Link href={hrefOf(slug)} aria-label={progress === null ? label : `${label}, goals ${Math.round(progress * 100)}% complete`}>
              <g className="petal" style={{ "--dx": `${Math.sin(middle) * 9}px`, "--dy": `${-Math.cos(middle) * 9}px` } as React.CSSProperties}>
                <path className="petal-shape" d={petalPath(from, from + SLICE)} fill={`url(#petal-${i})`} stroke={PETALS[i]} strokeWidth="9" strokeLinejoin="round" />
                {progress !== null && <path d={arc(OUTER - 9, ...rim)} fill="none" stroke={PLUM} strokeOpacity="0.16" strokeWidth="5" strokeLinecap="round" />}
                {progress !== null && progress > 0 && <path d={arc(OUTER - 9, rim[0], rim[0] + (rim[1] - rim[0]) * progress)} fill="none" stroke={PLUM} strokeWidth="5" strokeLinecap="round" />}
                <text textAnchor="middle" fill={PLUM} className="font-serif" fontSize="26">
                  {short.map((line, n) => <tspan key={line} x={x} y={y + (short[1] ? -10 : 2) + n * 28}>{line}</tspan>)}
                  {progress !== null && <tspan x={x} y={y + (short[1] ? 44 : 30)} fontSize="19" className="font-sans tabular-nums">{Math.round(progress * 100)}%</tspan>}
                </text>
              </g>
            </Link>
          </g>
        );
      })}
      <circle cx={C} cy={C} r="98" fill="#1b1023" stroke="#e9a6c2" strokeOpacity="0.45" />
      <text textAnchor="middle" className="font-serif" fill="#f7ede8">
        <tspan x={C} y={C - 4} fontSize={Math.min(56, 300 / Math.max(4, name.length))}>{name}</tspan>
        <tspan x={C} y={C + 28} fontSize="21" fill="#e9a6c2" fontStyle="italic">{words.slice(0, half).join(" ")}</tspan>
        <tspan x={C} y={C + 53} fontSize="21" fill="#e9a6c2" fontStyle="italic">{words.slice(half).join(" ")}</tspan>
      </text>
    </svg>
  );
}
