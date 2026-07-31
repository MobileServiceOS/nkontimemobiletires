// src/components/MoneyInput.tsx
// ═══════════════════════════════════════════════════════════════════
//  A numeric field that does not fight the person typing into it.
//
//  It holds the raw STRING while focused, which is what makes four
//  otherwise-broken cases work:
//    · clearing the field stays cleared (no snap-back to a default)
//    · "0" survives, instead of being swallowed by a `|| fallback`
//    · "1." is a legal intermediate state on the way to "1.5"
//    · a Firestore settings sync landing mid-edit does not overwrite
//      what is being typed — external values only sync in on blur
//
//  Commit fires on every valid keystroke as well as on blur, so pricing
//  rules persist without the operator having to tap away from the field.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useState, type CSSProperties } from 'react';

interface Props {
  value: number | string | null | undefined;
  onCommit: (value: number | '') => void;
  style?: CSSProperties;
  placeholder?: string;
  disabled?: boolean;
}

const fmt = (v: number | string | null | undefined): string =>
  v == null || v === '' ? '' : String(v);

export function MoneyInput({ value, onCommit, style, placeholder, disabled }: Props) {
  const [local, setLocal] = useState<string>(() => fmt(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setLocal(fmt(value));
  }, [value, focused]);

  const commit = (raw: string) => {
    const trimmed = String(raw || '').trim();
    if (trimmed === '') { onCommit(''); return; }
    const n = Number(trimmed);
    if (Number.isFinite(n)) onCommit(n);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      pattern="[0-9.]*"
      value={local}
      placeholder={placeholder || '0'}
      disabled={disabled || false}
      onFocus={() => setFocused(true)}
      onBlur={(e) => { setFocused(false); commit(e.target.value); }}
      onChange={(e) => {
        const raw = e.target.value;
        // Digits and at most one decimal point. Empty is allowed.
        if (raw === '' || /^[0-9]*\.?[0-9]*$/.test(raw)) {
          setLocal(raw);
          // Commit only complete numbers — "1." is displayed but not stored.
          if (raw === '' || /^[0-9]+\.?[0-9]*$/.test(raw)) commit(raw);
        }
      }}
      style={style}
    />
  );
}
