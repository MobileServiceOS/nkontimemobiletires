// src/components/CityInput.tsx
// ═══════════════════════════════════════════════════════════════════
//  City picker with recents, quick picks, and free-text fallback.
//
//  The dropdown is rendered as a FIXED-position layer measured off the
//  input's bounding box rather than as an absolutely-positioned child.
//  Inside the app's scrolling card stack an absolute dropdown gets
//  clipped by the card's overflow; fixed positioning escapes that, at the
//  cost of having to re-measure on scroll and resize.
//
//  It flips above the input when there is not enough room below — on a
//  phone with the keyboard up, "below" is often 40px of nothing.
//
//  Selection uses onMouseDown, not onClick: onBlur fires first on a click
//  and would close the list before the choice registered.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CITY_LIST, TOP_CITIES } from '@/config/cities';
import { KEYS, load, persist } from '@/lib/storage';

interface Props {
  value: string;
  onChange: (city: string) => void;
}

export function CityInput({ value, onChange }: Props) {
  const [q, setQ] = useState(value || '');
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recentCities = useMemo(() => load<string[]>(KEYS.cities, []).slice(0, 6), []);

  useEffect(() => setQ(value || ''), [value]);

  const matches = useMemo(() => {
    if (!q.trim()) return [];
    const lq = q.toLowerCase();
    return CITY_LIST.filter((c) => c.toLowerCase().includes(lq)).slice(0, 12);
  }, [q]);

  const updateRect = () => {
    if (inputRef.current) setRect(inputRef.current.getBoundingClientRect());
  };

  const pick = (c: string) => {
    onChange(c);
    setQ(c);
    setOpen(false);
    const rest = load<string[]>(KEYS.cities, []).filter((x) => x !== c);
    persist(KEYS.cities, [c, ...rest].slice(0, 8));
    inputRef.current?.blur();
  };

  useEffect(() => {
    if (!open) return;
    updateRect();
    const onScroll = () => updateRect();
    // Capture phase: the input sits inside a scrolling container whose
    // scroll events do not bubble to window.
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  const ddStyle = useMemo<CSSProperties>(() => {
    if (!rect) return { display: 'none' };
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const navReserve = 120; // bottom nav + home indicator safe area
    const spaceBelow = vh - rect.bottom - navReserve;
    const spaceAbove = rect.top - 16;
    const showAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxH = Math.max(160, Math.min(260, showAbove ? spaceAbove - 8 : spaceBelow - 8));
    return {
      position: 'fixed',
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      top: showAbove ? 'auto' : `${rect.bottom + 6}px`,
      bottom: showAbove ? `${vh - rect.top + 6}px` : 'auto',
      maxHeight: `${maxH}px`,
      zIndex: 9999,
      background: 'var(--s2)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--r2)',
      boxShadow: '0 12px 40px rgba(0,0,0,.6),0 0 0 1px rgba(79,142,247,.15)',
      overflowY: 'auto',
      WebkitOverflowScrolling: 'touch',
      animation: 'fadeSlideUp .18s ease',
    };
  }, [rect]);

  const option = (c: string, icon: string) => (
    <div
      key={c}
      className="city-option"
      onMouseDown={(e) => { e.preventDefault(); pick(c); }}
    >
      <span>{icon}</span>
      {c}
    </div>
  );

  return (
    <div className="city-input-wrap">
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => { setQ(e.target.value); onChange(e.target.value); setOpen(true); updateRect(); }}
        onFocus={() => { setOpen(true); updateRect(); }}
        // Delayed so a pick registers before the list unmounts.
        onBlur={() => setTimeout(() => setOpen(false), 200)}
        placeholder="Type a city…"
        autoComplete="off"
        style={{
          width: '100%', border: '1px solid var(--border)', background: 'var(--s3)',
          color: 'var(--t1)', borderRadius: 'var(--r3)', padding: '13px 15px',
          outline: 'none', fontSize: 16,
        }}
      />

      {!open && !q && (
        <div className="chip-row" style={{ marginTop: 8 }}>
          {TOP_CITIES.slice(0, 6).map((c) => (
            <button
              key={c}
              type="button"
              className={`chip city sm${value === c ? ' active' : ''}`}
              onClick={() => pick(c)}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {open && rect && (
        <div style={ddStyle}>
          {!q && (
            <div>
              {recentCities.length > 0 && (
                <>
                  <div className="city-section-head">Recent</div>
                  {recentCities.map((c) => option(c, '🕐'))}
                </>
              )}
              <div className="city-section-head">Quick picks</div>
              {TOP_CITIES.map((c) => option(c, '📍'))}
            </div>
          )}
          {q && matches.map((c) => option(c, '📍'))}
          {q && matches.length === 0 && (
            // Nothing matched — let the operator use whatever they typed
            // rather than forcing an entry from the list.
            <div
              className="city-option"
              style={{ color: '#999' }}
              onMouseDown={(e) => { e.preventDefault(); pick(q); }}
            >
              Use &quot;{q}&quot; →
            </div>
          )}
        </div>
      )}
    </div>
  );
}
