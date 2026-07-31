// src/components/Header.tsx

import { BUSINESS, LOGO_SRC } from '@/config/business';
import type { SyncStatus } from '@/types';

interface Props {
  syncStatus: SyncStatus;
  /** Omitted in local-only mode, where there is no session to end. */
  onSignOut?: (() => void) | null;
}

export function Header({ syncStatus, onSignOut }: Props) {
  const isLive = syncStatus === 'connected';
  const isSyncing = syncStatus === 'syncing';

  return (
    <div className="header-compact">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <img
          src={LOGO_SRC}
          alt="NK"
          style={{
            width: 32, height: 32, objectFit: 'contain', borderRadius: 9, flexShrink: 0,
            boxShadow: '0 2px 10px rgba(0,0,0,.5), 0 0 0 1px rgba(79,142,247,.15)',
          }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
        <div>
          <h1>{BUSINESS.name}</h1>
          <p>{BUSINESS.locationLine}</p>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span
          className={isSyncing ? 'syncing' : ''}
          style={{
            fontSize: 9, fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase',
            color: isLive ? 'var(--green)' : 'var(--t3)',
            textShadow: isLive ? '0 0 8px rgba(34,197,94,.4)' : 'none',
          }}
        >
          {isLive ? '● Live' : isSyncing ? '○ Sync' : '○ Local'}
        </span>
        {onSignOut && (
          <button
            onClick={() => onSignOut()}
            style={{
              background: 'var(--s3)', border: '1px solid var(--border)', color: 'var(--t3)',
              fontSize: 10, cursor: 'pointer', padding: '5px 10px', borderRadius: 7, fontWeight: 700,
            }}
          >
            Out
          </button>
        )}
      </div>
    </div>
  );
}
