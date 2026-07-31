// src/components/ErrorBoundary.tsx
// ═══════════════════════════════════════════════════════════════════
//  Last line of defense around the whole app.
//
//  "Reload App" clears the error state rather than calling
//  location.reload(): the app is local-first, so re-rendering recovers
//  from a transient render crash without a network round trip — and
//  without risking a reload that fails while the operator is offline at
//  a roadside job. The raw error is shown, truncated, because the person
//  hitting this is usually on the phone to whoever can fix it.
// ═══════════════════════════════════════════════════════════════════

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  crashed: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { crashed: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { crashed: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('N&K On Time crash:', error, info);
  }

  render(): ReactNode {
    if (!this.state.crashed) return this.props.children;

    return (
      <div
        style={{
          height: '100%', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          background: '#0a0a0f', padding: 32, gap: 16,
        }}
      >
        <div style={{ fontSize: 40 }}>⚠️</div>
        <div style={{ color: '#f0f0fa', fontSize: 18, fontWeight: 700, textAlign: 'center' }}>
          Something went wrong
        </div>
        <div style={{ color: '#8888a8', fontSize: 13, textAlign: 'center', lineHeight: 1.6, maxWidth: 280 }}>
          The app hit an error. Tap to recover.
        </div>
        <div
          style={{
            color: '#44445a', fontSize: 11, textAlign: 'center', fontFamily: 'monospace',
            maxWidth: 320, wordBreak: 'break-all', marginTop: 4,
          }}
        >
          {String(this.state.error || '').slice(0, 140)}
        </div>
        <button
          onClick={() => this.setState({ crashed: false, error: null })}
          style={{
            background: 'linear-gradient(135deg,#5a97ff,#3d7ef5)', color: '#fff',
            border: 'none', borderRadius: 12, padding: '14px 28px',
            fontSize: 15, fontWeight: 700, cursor: 'pointer', marginTop: 8,
          }}
        >
          Reload App
        </button>
      </div>
    );
  }
}
