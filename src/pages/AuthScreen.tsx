// src/pages/AuthScreen.tsx
// ═══════════════════════════════════════════════════════════════════
//  Sign-in. Single-tenant: there is no sign-up path, because there is
//  exactly one business and its accounts are provisioned by the owner.
//  Firebase's own error messages are surfaced verbatim rather than
//  flattened to "Auth failed" — "wrong password" and "network error"
//  need different responses from the person holding the phone.
// ═══════════════════════════════════════════════════════════════════

import { useState } from 'react';
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup, type User } from 'firebase/auth';
import { BUSINESS, LOGO_SRC } from '@/config/business';
import { authErrorMessage } from '@/lib/authErrors';
import { auth } from '@/lib/firebase';

interface Props {
  onAuth: (user: User) => void;
}

export function AuthScreen({ onAuth }: Props) {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const a = auth();
    if (!a) { setErr('Sign-in is unavailable — check your connection.'); return; }
    if (!email || !pass) { setErr('Enter your email and password.'); return; }
    setBusy(true);
    setErr('');
    try {
      const c = await signInWithEmailAndPassword(a, email, pass);
      onAuth(c.user);
    } catch (e) {
      setErr(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const a = auth();
    if (!a) { setErr('Sign-in is unavailable — check your connection.'); return; }
    setErr('');
    try {
      const c = await signInWithPopup(a, new GoogleAuthProvider());
      onAuth(c.user);
    } catch (e) {
      // Closing the popup yourself is not a failure — say nothing.
      setErr(authErrorMessage(e));
    }
  };

  return (
    <div
      style={{
        height: '100%', display: 'flex', flexDirection: 'column',
        background: '#0a0a0a', padding: '0 24px', paddingTop: 'env(safe-area-inset-top)',
      }}
    >
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingBottom: 16 }}>
        <img
          src={LOGO_SRC}
          alt={`${BUSINESS.name} ${BUSINESS.tagline}`}
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          style={{
            width: 88, height: 88, objectFit: 'contain', borderRadius: 18, marginBottom: 20,
            boxShadow: '0 4px 20px rgba(0,0,0,.6), 0 0 0 1px rgba(79,142,247,.15)',
            animation: 'scaleIn .5s ease',
          }}
        />
        <div className="shimmer-text" style={{ fontSize: 24, fontWeight: 700, marginBottom: 4, textAlign: 'center', lineHeight: 1.2 }}>
          {BUSINESS.name}
        </div>
        <div style={{ color: '#555', fontSize: 13, fontWeight: 600, textAlign: 'center' }}>
          {BUSINESS.locationLine}
        </div>
      </div>

      <div style={{ paddingBottom: 'calc(32px + env(safe-area-inset-bottom))' }}>
        {err && (
          <div
            style={{
              background: 'var(--red-dim)', border: '1px solid rgba(239,68,68,.3)', color: '#f87171',
              padding: '12px 16px', borderRadius: 12, fontSize: 13, fontWeight: 600, marginBottom: 16,
            }}
          >
            {err}
          </div>
        )}

        <div className="auth-field">
          <label className="auth-label">Email</label>
          <input
            className="auth-inp2"
            type="email"
            placeholder="you@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoCapitalize="off"
          />
        </div>

        <div className="auth-field" style={{ marginBottom: 20 }}>
          <label className="auth-label">Password</label>
          <input
            className="auth-inp2"
            type="password"
            placeholder="••••••••"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </div>

        <button className="auth-btn-main press-scale" onClick={submit} disabled={busy}>
          {busy ? 'Working…' : 'Sign In'}
        </button>

        <button className="auth-btn-google press-scale" onClick={google}>
          <svg width="18" height="18" viewBox="0 0 18 18">
            <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" />
            <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" />
            <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" />
            <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" />
          </svg>
          Continue with Google
        </button>

        <div style={{ textAlign: 'center', fontSize: 12, color: '#444', padding: 8 }}>
          Owner access only · Contact admin
        </div>
      </div>
    </div>
  );
}
