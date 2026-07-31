// src/components/ProgressRing.tsx

import type { ReactNode } from 'react';
import { clamp } from '@/lib/format';

interface Props {
  size: number;
  stroke: number;
  pct: number;
  color: string;
  children?: ReactNode;
}

/** An SVG donut gauge. The arc is drawn by leaving part of the stroke
 *  dash undrawn, so the fill animates from the CSS transition on
 *  strokeDashoffset rather than from re-rendering a path. */
export function ProgressRing({ size, stroke, pct, color, children }: Props) {
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (clamp(pct, 0, 100) / 100) * circ;

  return (
    <div className="progress-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle className="progress-ring-bg" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} />
        <circle
          className="progress-ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          stroke={color}
          style={{ strokeDasharray: circ, strokeDashoffset: offset, color }}
        />
      </svg>
      <div className="progress-ring-label">{children}</div>
    </div>
  );
}
