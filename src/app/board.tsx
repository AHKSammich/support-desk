"use client";

import Link from "next/link";
import { useState } from "react";

export type Call = { id: number; label: string; href?: string };
export type Cause = { key: string; kind: string; label: string; note: string; ids: number[]; href?: string };

const ROW = 44;
const CORDS = ["coral", "marigold", "sky", "mint", "pink"];

/** Open tickets on the left, what they share on the right, and a cord for every match. */
export function Board({ calls, causes, caption }: { calls: Call[]; causes: Cause[]; caption: string }) {
  const [chosen, setChosen] = useState(causes[0]?.key);
  const active = causes.find((c) => c.key === chosen) ?? causes[0];
  const height = Math.max(calls.length, causes.length * 1.6, 3) * ROW;
  const callY = (i: number) => ((i + 0.5) * height) / calls.length;
  const causeY = (i: number) => ((i + 0.5) * height) / causes.length;
  const cords = causes.flatMap((cause, c) =>
    cause.ids.flatMap((id) => {
      const i = calls.findIndex((call) => call.id === id);
      if (i < 0) return [];
      const [a, b] = [callY(i), causeY(c)];
      return [{ key: `${cause.key}-${id}`, on: cause === active, colour: CORDS[c % CORDS.length]!, path: `M0 ${a} C 38 ${a + 26}, 62 ${b + 26}, 100 ${b}` }];
    }));
  cords.sort((x, y) => Number(x.on) - Number(y.on));

  return (
    <figure className="board">
      <div className="panel" style={{ height }}>
        <ul className="calls">
          {calls.map((call, i) => {
            const on = active?.ids.includes(call.id);
            return (
              <li key={call.id} className={on ? "on" : ""} style={{ top: callY(i) }}>
                {call.href ? <Link href={call.href}>{call.label}</Link> : <span>{call.label}</span>}
                <i className={on ? `jack lit ${CORDS[causes.indexOf(active!) % CORDS.length]}` : "jack"} />
              </li>
            );
          })}
        </ul>
        <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
          {cords.map((cord) => (
            <path key={cord.key} d={cord.path} vectorEffect="non-scaling-stroke"
              className={`cord ${cord.colour} ${cord.on ? "on" : ""}`} />
          ))}
        </svg>
        <ul className="causes">
          {causes.map((cause, i) => (
            <li key={cause.key} className={`${CORDS[i % CORDS.length]} ${cause === active ? "on" : ""}`} style={{ top: causeY(i) }}>
              <i className={`jack lit ${CORDS[i % CORDS.length]}`} />
              <button type="button" aria-pressed={cause === active} onClick={() => setChosen(cause.key)}
                onMouseEnter={() => setChosen(cause.key)} onFocus={() => setChosen(cause.key)}>
                <small>{cause.kind}</small><strong>{cause.label}</strong><small>{cause.note}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <figcaption>
        {caption}
        {active?.href && <Link href={active.href} className="show">Show the {active.ids.length} for {active.label}</Link>}
      </figcaption>
    </figure>
  );
}
