import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  exportRowsToCsv,
  formatInr,
  formatQty,
  formatShortDate,
  isOverdue,
} from '../lib/format';
import type { MovementDirection, MovementRecord } from '../types/domain';

interface MovementsViewProps {
  movements: MovementRecord[];
  onLogMovement: () => void;
  onMarkChallanComplete: (movement: MovementRecord) => void;
  onDeleteMovement: (movement: MovementRecord) => void;
}

const DIRECTION_LABEL: Record<MovementDirection, { text: string; cls: string }> = {
  internal_run: { text: 'In-House', cls: 'badge-blue' },
  outward_vendor: { text: 'Outward → Vendor', cls: 'badge-copper' },
  inward_vendor: { text: 'Inward ← Vendor', cls: 'badge-green' },
};

export const MovementsView: React.FC<MovementsViewProps> = ({
  movements,
  onLogMovement,
  onMarkChallanComplete,
  onDeleteMovement,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<
    'all' | 'open_vendor' | 'vendor' | 'internal'
  >('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return movements.filter((m) => {
      if (
        filter === 'open_vendor' &&
        !(m.direction === 'outward_vendor' && m.status === 'open')
      ) {
        return false;
      }
      if (filter === 'vendor' && m.locationType !== 'vendor') return false;
      if (filter === 'internal' && m.locationType !== 'internal') return false;
      if (!q) return true;
      return (
        m.lotCode.toLowerCase().includes(q) ||
        m.challanNo.toLowerCase().includes(q) ||
        m.stageName.toLowerCase().includes(q) ||
        m.vendorName.toLowerCase().includes(q) ||
        m.styleName.toLowerCase().includes(q)
      );
    });
  }, [movements, query, filter]);

  const handleExport = () => {
    exportRowsToCsv(
      `sds-garments-movements-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Date',
        'Challan',
        'Lot',
        'Style',
        'Stage',
        'Direction',
        'Vendor',
        'Qty',
        'Unit',
        'Bundle Size',
        'Adas Pieces',
        'Loose Pieces',
        'Wastage (kg)',
        'Rate (INR)',
        'Total Cost (INR)',
        'Status',
        'Notes',
      ],
      filtered.map((m) => [
        m.activityDate,
        m.challanNo,
        m.lotCode,
        m.styleName,
        m.stageName,
        m.direction,
        m.vendorName || 'In-House',
        m.qtyProcessed,
        m.unit,
        m.bundleSize || 10,
        m.rejectedQty,
        m.looseQty || 0,
        m.wastageQty,
        m.ratePerUnitInr,
        m.totalCostInr,
        m.status,
        m.notes,
      ])
    );
  };

  return (
    <>
      <div className="filter-bar">
        <div className="search-box">
          <Search size={16} />
          <input
            id="movements-search"
            type="search"
            className="search-input"
            placeholder="Search challan, lot code, stage, vendor..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleExport}
          disabled={filtered.length === 0}
        >
          <Download size={15} /> CSV
        </button>

        <button
          id="btn-log-movement"
          type="button"
          className="btn btn-primary"
          onClick={onLogMovement}
        >
          <Plus size={16} /> Log Movement
        </button>
      </div>

      <div className="chip-row">
        {(
          [
            ['all', `All Logs (${movements.length})`],
            ['open_vendor', 'Open Vendor Challans'],
            ['vendor', 'Outside Vendors'],
            ['internal', 'In-House Floor'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            className={`chip ${filter === val ? 'active' : ''}`}
            onClick={() => setFilter(val)}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontWeight: 700 }}>No movement entries found</div>
          <div style={{ fontSize: '13.5px' }}>
            Log a Cutting count, QC Adas / Loose split, or outside vendor challan.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onLogMovement}
          >
            <Plus size={16} /> Log First Movement
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="card desktop-table-only" style={{ padding: 0 }}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date / Challan</th>
                    <th>Lot &amp; Stage</th>
                    <th>Flow &amp; Party</th>
                    <th>Quantity</th>
                    <th>Adas / Loose / Waste</th>
                    <th>Cost (INR)</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 80).map((m) => {
                    const dir = DIRECTION_LABEL[m.direction];
                    const overdue =
                      m.status === 'open' &&
                      m.expectedReturnDate &&
                      isOverdue(m.expectedReturnDate);
                    return (
                      <tr key={m.id}>
                        <td>
                          <div className="mono" style={{ fontWeight: 600 }}>
                            {formatShortDate(m.activityDate)}
                          </div>
                          <div
                            className="mono"
                            style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}
                          >
                            {m.challanNo || '—'}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700 }}>
                            <span className="mono">{m.lotCode}</span> · {m.stageName}
                          </div>
                          <div
                            style={{ fontSize: '12px', color: 'var(--text-secondary)' }}
                          >
                            {m.styleName}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${dir.cls}`}>{dir.text}</span>
                          <div
                            style={{
                              fontSize: '12.5px',
                              fontWeight: 600,
                              marginTop: '3px',
                            }}
                          >
                            {m.vendorName || 'In-House Floor'}
                          </div>
                        </td>
                        <td className="mono" style={{ fontWeight: 700 }}>
                          {formatQty(m.qtyProcessed, m.unit)}
                        </td>
                        <td className="mono" style={{ fontSize: '12px' }}>
                          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                            {m.rejectedQty > 0 && (
                              <span className="badge badge-red">
                                {m.rejectedQty} Adas
                              </span>
                            )}
                            {(m.looseQty || 0) > 0 && (
                              <span className="badge badge-amber">
                                {m.looseQty} Loose
                              </span>
                            )}
                            {m.wastageQty > 0 && (
                              <span className="badge badge-neutral">
                                {m.wastageQty} kg waste
                              </span>
                            )}
                            {m.rejectedQty === 0 &&
                              (m.looseQty || 0) === 0 &&
                              m.wastageQty === 0 && <span>—</span>}
                          </div>
                        </td>
                        <td className="mono" style={{ fontWeight: 700 }}>
                          {formatInr(m.totalCostInr)}
                        </td>
                        <td>
                          {m.status === 'open' ? (
                            <span
                              className={`badge ${
                                overdue ? 'badge-red' : 'badge-amber'
                              }`}
                            >
                              {overdue ? 'Overdue' : 'Open Challan'}
                            </span>
                          ) : (
                            <span className="badge badge-green">Closed</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {m.status === 'open' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onMarkChallanComplete(m)}
                              style={{ marginRight: '6px' }}
                            >
                              <CheckCircle2 size={14} /> Mark Received
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            aria-label={`Delete movement ${m.challanNo}`}
                            onClick={() => onDeleteMovement(m)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="mobile-cards">
            {filtered.slice(0, 60).map((m) => {
              const dir = DIRECTION_LABEL[m.direction];
              const overdue =
                m.status === 'open' &&
                m.expectedReturnDate &&
                isOverdue(m.expectedReturnDate);
              return (
                <div className="move-card" key={m.id}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <span className={`badge ${dir.cls}`}>{dir.text}</span>
                    <span
                      className="mono"
                      style={{ fontSize: '12px', color: 'var(--text-secondary)' }}
                    >
                      {formatShortDate(m.activityDate)} · {m.challanNo || 'Log'}
                    </span>
                  </div>

                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14.5px' }}>
                      <span className="mono">{m.lotCode}</span> · {m.stageName}
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                      {m.vendorName || 'In-House Floor'} · {m.styleName}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: 'var(--bg-canvas)',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      fontSize: '13px',
                      flexWrap: 'wrap',
                      gap: '6px',
                    }}
                  >
                    <strong className="mono">
                      {formatQty(m.qtyProcessed, m.unit)}
                    </strong>
                    {m.rejectedQty > 0 && (
                      <span className="badge badge-red mono">
                        {m.rejectedQty} Adas
                      </span>
                    )}
                    {(m.looseQty || 0) > 0 && (
                      <span className="badge badge-amber mono">
                        {m.looseQty} Loose
                      </span>
                    )}
                    <span className="mono">{formatInr(m.totalCostInr)}</span>
                  </div>

                  {m.notes && (
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                      {m.notes}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-end',
                      gap: '8px',
                    }}
                  >
                    {m.status === 'open' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onMarkChallanComplete(m)}
                      >
                        <CheckCircle2 size={14} /> Mark Received
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onDeleteMovement(m)}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
};
