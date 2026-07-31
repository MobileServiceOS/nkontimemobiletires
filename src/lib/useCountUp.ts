// src/lib/useCountUp.ts
// ═══════════════════════════════════════════════════════════════════
//  Animate a number up from zero, once.
//
//  Only the FIRST value animates — the dashboard hero rolling up to this
//  week's profit when the app opens. Later changes (a job saved, a
//  Firestore sync landing) snap instantly, because re-animating from zero
//  every time the total moved would read as the number resetting.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useRef, useState } from 'react';

export function useCountUp(target: number, durationMs = 700): number {
  const [value, setValue] = useState(0);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) {
      setValue(target);
      return;
    }
    startedRef.current = true;

    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      // Cubic ease-out: fast start, gentle settle onto the final figure.
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(target * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else setValue(target);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);

  return value;
}
