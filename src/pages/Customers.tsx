// src/pages/Customers.tsx
// ═══════════════════════════════════════════════════════════════════
//  The customer directory. Ported from Mobile Service OS.
//
//  Every row is assembled from job history (see lib/customers), so this
//  page needed no migration and cannot drift from what was logged.
//
//  The header counts lead with "due a call" — customers overdue against
//  their own visit rhythm. A directory that only lists people is an
//  address book; the point of this one is to surface who to contact.
// ═══════════════════════════════════════════════════════════════════

import { useMemo, useState, type CSSProperties } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { money } from '@/lib/format';
import { isDueForContact, sortCustomers, type CustomerSort } from '@/lib/customers';
import { searchCustomers } from '@/lib/searchCustomers';
import { telHref } from '@/lib/phone';
import type { Customer } from '@/types';

interface Props {
  customers: Customer[];
  onOpen: (id: string) => void;
}

const TIER_COLOR: Record<string, string> = {
  Platinum: '#a855f7',
  Gold: 'var(--gold)',
  Standard: 'var(--t3)',
};

const inp: CSSProperties = {
  width: '100%', border: '1px solid var(--border)', background: 'var(--s3)',
  color: 'var(--t1)', borderRadius: 'var(--r3)', padding: '12px 14px', outline: 'none', fontSize: 15,
};

const kpiBox: CSSProperties = {
  background: 'var(--s2)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px',
};

const kpiLabel: CSSProperties = {
  fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.6px', color: 'var(--t3)',
};

const kpiNum: CSSProperties = {
  fontSize: 22, fontWeight: 800, fontFamily: '"IBM Plex Mono",monospace',
  letterSpacing: '-1px', lineHeight: 1.1,
};

const SORTS: [CustomerSort, string][] = [
  ['recent', 'Recent'], ['value', 'Top spend'], ['visits', 'Most visits'], ['name', 'A–Z'],
];

export function Customers({ customers, onOpen }: Props) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<CustomerSort>('recent');
  const [onlyDue, setOnlyDue] = useState(false);

  const dueCount = useMemo(() => customers.filter(isDueForContact).length, [customers]);
  const lifetime = useMemo(
    () => customers.reduce((t, c) => t + c.lifetimeRevenue, 0),
    [customers],
  );
  const repeatCount = useMemo(() => customers.filter((c) => c.jobCount > 1).length, [customers]);

  const visible = useMemo(() => {
    let list = query.trim() ? searchCustomers(customers, query) : customers.slice();
    if (onlyDue) list = list.filter(isDueForContact);
    // A search is already ranked by relevance — re-sorting would throw
    // that away and bury the obvious match.
    return query.trim() ? list : sortCustomers(list, sort);
  }, [customers, query, sort, onlyDue]);

  if (customers.length === 0) {
    return (
      <div className="screen">
        <div className="page page-enter">
          <EmptyState
            icon="👤"
            title="No customers yet"
            sub="Customers appear here automatically once you log a job with a name or phone number."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="page page-enter">
        <div className="section-label">Customers</div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 12 }}>
          <div style={kpiBox}>
            <div style={kpiLabel}>Total</div>
            <div style={{ ...kpiNum, color: 'var(--t1)' }}>{customers.length}</div>
            <div style={{ fontSize: 10, color: 'var(--t3)' }}>{repeatCount} repeat</div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>Lifetime</div>
            <div style={{ ...kpiNum, color: 'var(--green)', fontSize: 18 }}>{money(lifetime)}</div>
            <div style={{ fontSize: 10, color: 'var(--t3)' }}>all revenue</div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>Due a call</div>
            <div style={{ ...kpiNum, color: dueCount > 0 ? 'var(--gold)' : 'var(--t2)' }}>{dueCount}</div>
            <div style={{ fontSize: 10, color: 'var(--t3)' }}>overdue</div>
          </div>
        </div>

        <div className="card card-pad stack" style={{ marginBottom: 12 }}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, city or tire size…"
            style={inp}
          />
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 2 }}>
            <button
              type="button"
              className={`chip sm${onlyDue ? ' active' : ''}`}
              onClick={() => setOnlyDue(!onlyDue)}
              style={{ flexShrink: 0 }}
            >
              Due a call <span style={{ opacity: 0.6, marginLeft: 4, fontFamily: '"IBM Plex Mono",monospace' }}>{dueCount}</span>
            </button>
            {!query.trim() && SORTS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`chip sm${sort === k ? ' active' : ''}`}
                onClick={() => setSort(k)}
                style={{ flexShrink: 0 }}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 11, color: 'var(--t3)' }}>
            {visible.length} {visible.length === 1 ? 'customer' : 'customers'}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="card card-pad" style={{ textAlign: 'center', color: 'var(--t3)', fontSize: 13, padding: '30px 20px' }}>
            <div style={{ fontSize: 36, marginBottom: 8, opacity: 0.5 }}>🔍</div>
            <div>No customers match.</div>
          </div>
        ) : (
          <div className="stack">
            {visible.map((c) => {
              const due = isDueForContact(c);
              return (
                <div key={c.id} className="job-row card-anim press-scale" style={{ cursor: 'pointer' }} onClick={() => onOpen(c.id)}>
                  <div className="job-icon">{c.jobCount > 1 ? '🔁' : c.jobCount === 0 ? '📅' : '👤'}</div>
                  <div className="job-main">
                    <div className="job-title">
                      {c.name}
                      {c.vipTier !== 'Standard' && (
                        <span style={{ fontSize: 9, fontWeight: 800, color: TIER_COLOR[c.vipTier], marginLeft: 7, letterSpacing: '.5px' }}>
                          {c.vipTier.toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="job-meta">
                      {c.phoneDisplay || 'no phone'}
                      {c.usualCity ? ` · ${c.usualCity}` : ''}
                      {c.usualTireSize ? ` · ${c.usualTireSize}` : ''}
                    </div>
                    <div style={{ marginTop: 7, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {/* Someone with only a booking has no history to
                          report — say "booked", not "0 jobs". */}
                      {c.jobCount > 0 && (
                        <span className="pill gray">{c.jobCount} job{c.jobCount === 1 ? '' : 's'}</span>
                      )}
                      {c.scheduledCount > 0 && (
                        <span className="pill" style={{ background: 'var(--blue-dim)', color: 'var(--blue)' }}>
                          {c.scheduledCount} booked
                        </span>
                      )}
                      {due && <span className="pill gold">Due a call</span>}
                      {c.jobCount > 0 && c.status === 'Inactive' && <span className="pill red">Inactive</span>}
                      {c.tags.map((t) => <span key={t} className="pill gray">{t}</span>)}
                    </div>
                  </div>
                  <div className="job-right">
                    <div style={{ fontFamily: '"IBM Plex Mono",monospace', fontSize: 17, fontWeight: 700, color: 'var(--t1)', letterSpacing: '-1px' }}>
                      {money(c.lifetimeRevenue)}
                    </div>
                    {c.phone && (
                      <a
                        href={telHref(c.phone)}
                        onClick={(e) => e.stopPropagation()}
                        style={{ fontSize: 10, color: 'var(--blue)', marginTop: 3, fontWeight: 700, textDecoration: 'none' }}
                      >
                        Call
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
