// src/components/EmptyState.tsx

import type { ReactNode } from 'react';
import { LOGO_SRC } from '@/config/business';

interface Props {
  icon: ReactNode;
  title: string;
  sub?: string;
  action?: ReactNode;
  /** Set false to drop the watermark logo — used inside nested cards where
   *  a second logo reads as a broken image rather than branding. */
  branded?: boolean;
}

export function EmptyState({ icon, title, sub, action, branded }: Props) {
  return (
    <div className="empty-premium page-enter">
      {branded !== false && (
        <img
          src={LOGO_SRC}
          alt=""
          style={{ width: 80, height: 80, objectFit: 'contain', opacity: 0.07, display: 'block', margin: '0 auto 8px' }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
      )}
      <div className="icon" style={{ opacity: branded === false ? 0.7 : 0.55 }}>{icon}</div>
      <div className="title">{title}</div>
      {sub && <div className="sub">{sub}</div>}
      {action && <div style={{ marginTop: 22 }}>{action}</div>}
    </div>
  );
}
