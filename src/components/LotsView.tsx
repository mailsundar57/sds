import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Edit3,
  Factory,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  formatInr,
  formatKg,
  formatPieces,
  formatShortDate,
  isOverdue,
} from '../lib/format';
import { LotPipelineDiagram } from './LotPipelineDiagram';
import type {
  LotStatus,
  MovementRecord,
  ProductionLot,
  StartSource,
  WorkflowStage,
} from '../types/domain';

interface LotsViewProps {
  lots: ProductionLot[];
  stages: WorkflowStage[];
  movements: MovementRecord[];
  onNewLot: () => void;
  onEditLot: (lot: ProductionLot) => void;
  onDeleteLot: (lot: ProductionLot) => void;
  onLogMoveForLot: (lot: ProductionLot) => void;
}

const STATUS_BADGE: Record<LotStatus, { label: string; cls: string }> = {
  planned: { label: 'Planned', cls: 'badge-neutral' },
  in_progress: { label: 'In-House', cls: 'badge-blue' },
  at_vendor: { label: 'At Vendor', cls: 'badge-copper' },
  completed: { label: 'Packed / Ready', cls: 'badge-green' },
  dispatched: { label: 'Dispatched', cls: 'badge-green' },
  on_hold: { label: 'On Hold', cls: 'badge-amber' },
};

export const LotsView: React.FC<LotsViewProps> = ({
  lots,
  stages,
  movements,
  onNewLot,
  onEditLot,
  onDeleteLot,
  onLogMoveForLot,
}) => {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | StartSource>('all');
  const [statusFilter, setStatusFilter] = useState<
    'active' | 'at_vendor' | 'completed' | 'all'
  >('active');
  const [expandedLotId, setExpandedLotId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lots.filter((lot) => {
      if (sourceFilter !== 'all' && lot.startSource !== sourceFilter) {
        return false;
      }
      if (
        statusFilter === 'active' &&
        (lot.status === 'dispatched' || lot.status === 'completed')
      ) {
        return false;
      }
      if (statusFilter === 'at_vendor' && lot.status !== 'at_vendor') {
        return false;
      }
      if (
        statusFilter === 'completed' &&
        lot.status !== 'completed' &&
        lot.status !== 'dispatched'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        lot.lotCode.toLowerCase().includes(q) ||
        lot.styleName.toLowerCase().includes(q) ||
        lot.buyerName.toLowerCase().includes(q) ||
        lot.color.toLowerCase().includes(q) ||
        lot.currentStageName.toLowerCase().includes(q) ||
        lot.currentVendorName.toLowerCase().includes(q)
      );
    });
  }, [lots, query, sourceFilter, statusFilter]);

  return (
    <>
      <div className="filter-bar">
        <div className="search-box">
          <Search size={16} />
          <input
            id="lots-search"
            type="search"
            className="search-input"
            placeholder="Search lot code, style, buyer, color, vendor..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <button
          id="btn-new-lot"
          type="button"
          className="btn btn-primary"
          onClick={onNewLot}
        >
          <Plus size={16} /> New Lot
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        <div className="chip-row">
          {(
            [
              ['active', 'Active WIP'],
              ['at_vendor', 'At Outside Vendors'],
              ['completed', 'Packed & Dispatched'],
              ['all', 'All Lots'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`chip ${statusFilter === val ? 'active' : ''}`}
              onClick={() => setStatusFilter(val)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="segmented" aria-label="Filter by starting material">
          <button
            type="button"
            className={`segmented-btn ${sourceFilter === 'all' ? 'active' : ''}`}
            onClick={() => setSourceFilter('all')}
          >
            All Sources
          </button>
          <button
            type="button"
            className={`segmented-btn ${sourceFilter === 'yarn' ? 'active' : ''}`}
            onClick={() => setSourceFilter('yarn')}
          >
            From Yarn
          </button>
          <button
            type="button"
            className={`segmented-btn ${sourceFilter === 'fabric' ? 'active' : ''}`}
            onClick={() => setSourceFilter('fabric')}
          >
            From Fabric
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontWeight: 700, fontSize: '16px' }}>
            No production lots match this filter
          </div>
          <div style={{ fontSize: '13.5px' }}>
            Start a new T-shirt batch from raw yarn or ready fabric.
          </div>
          <button type="button" className="btn btn-primary" onClick={onNewLot}>
            <Plus size={16} /> Create First Lot
          </button>
        </div>
      ) : (
        <div className="lot-grid">
          {filtered.map((lot) => {
            const st = STATUS_BADGE[lot.status] || STATUS_BADGE.in_progress;
            const pct =
              lot.targetPieces > 0
                ? Math.min(
                    100,
                    Math.round((lot.completedPieces / lot.targetPieces) * 100)
                  )
                : 0;
            const costPerPiece =
              lot.targetPieces > 0
                ? Math.round(lot.actualCostInr / lot.targetPieces)
                : 0;
            const late =
              lot.status !== 'dispatched' &&
              lot.status !== 'completed' &&
              isOverdue(lot.dueDate);
            const lotMoves = movements.filter(
              (m) => m.lotId === lot.id || m.lotCode === lot.lotCode
            );
            const isExpanded = expandedLotId === lot.id;

            return (
              <article className="lot-card" key={lot.id}>
                <div className="lot-head">
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '7px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span className="lot-code mono">{lot.lotCode}</span>
                      <span
                        className={`badge ${
                          lot.startSource === 'yarn'
                            ? 'badge-amber'
                            : 'badge-blue'
                        }`}
                      >
                        {lot.startSource === 'yarn'
                          ? 'Yarn Start'
                          : 'Fabric Start'}
                      </span>
                      {lot.priority === 'urgent' && (
                        <span className="badge badge-red">Urgent</span>
                      )}
                    </div>
                    <h3 className="lot-title">{lot.styleName}</h3>
                    <div className="lot-buyer">
                      {lot.buyerName} · {lot.color || 'Standard'}
                      {lot.fabricSpec ? ` · ${lot.fabricSpec}` : ''}
                    </div>
                  </div>
                  <span className={`badge ${st.cls}`}>{st.label}</span>
                </div>

                {/* Current Location Strip */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    fontSize: '13px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background:
                      lot.currentLocationType === 'vendor'
                        ? 'var(--accent-copper-soft)'
                        : 'var(--bg-subtle)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '7px',
                      fontWeight: 600,
                    }}
                  >
                    {lot.currentLocationType === 'vendor' ? (
                      <Building2 size={15} color="var(--accent-copper)" />
                    ) : (
                      <Factory size={15} color="var(--bg-ink)" />
                    )}
                    <span>
                      {lot.currentStageName}
                      {lot.currentVendorName
                        ? ` · ${lot.currentVendorName}`
                        : ' · In-House'}
                    </span>
                  </div>
                  <span
                    className="mono"
                    style={{
                      fontSize: '11.5px',
                      color: late ? 'var(--status-red)' : 'var(--text-secondary)',
                      fontWeight: late ? 700 : 500,
                    }}
                  >
                    Due {formatShortDate(lot.dueDate)}
                  </span>
                </div>

                {/* Quantitative Metrics (Cut, Dispatchable, Adas & Loose) */}
                <div className="lot-metrics">
                  <div>
                    <div className="lot-metric-label">Cut / Target</div>
                    <div className="lot-metric-val tabular">
                      {(lot.cutPieces || 0).toLocaleString('en-IN')}/
                      {lot.targetPieces.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Dispatchable</div>
                    <div className="lot-metric-val tabular">
                      {(lot.dispatchablePieces || 0).toLocaleString('en-IN')}{' '}
                      <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--text-secondary)' }}>
                        ({Math.floor((lot.dispatchablePieces || 0) / (lot.bundleSize || 10))}×{lot.bundleSize || 10})
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Adas / Loose</div>
                    <div className="lot-metric-val tabular">
                      <span style={{ color: lot.rejectedPieces > 0 ? 'var(--status-red)' : undefined }}>
                        {lot.rejectedPieces}
                      </span>
                      {' / '}
                      <span style={{ color: lot.loosePieces > 0 ? 'var(--status-amber)' : undefined }}>
                        {lot.loosePieces}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '11.5px',
                      color: 'var(--text-secondary)',
                      marginBottom: '5px',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>
                      Material {formatKg(lot.actualMaterialKg || lot.plannedMaterialKg)} · Spent{' '}
                      {formatInr(lot.actualCostInr)} ({formatInr(costPerPiece)}/pc)
                    </span>
                    <span className="tabular">
                      Adas {formatPieces(lot.rejectedPieces)} · Loose{' '}
                      {formatPieces(lot.loosePieces)}
                    </span>
                  </div>
                  <div className="progress-bar">
                    <div style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {lot.sizeBreakdown && (
                  <div
                    className="mono"
                    style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}
                  >
                    Sizes: {lot.sizeBreakdown}
                  </div>
                )}

                {isExpanded && (
                  <div
                    style={{
                      borderTop: '1px dashed var(--border-strong)',
                      paddingTop: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <LotPipelineDiagram
                      lot={lot}
                      stages={stages}
                      movements={movements}
                      compact
                    />

                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Movement Trail ({lotMoves.length})
                    </div>
                    {lotMoves.length === 0 ? (
                      <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                        No movements logged for this lot yet.
                      </div>
                    ) : (
                      lotMoves.slice(0, 6).map((m) => (
                        <div
                          key={m.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: '8px',
                            fontSize: '12px',
                            padding: '6px 8px',
                            borderRadius: '6px',
                            background: 'var(--bg-canvas)',
                          }}
                        >
                          <div>
                            <strong>{m.stageName}</strong>{' '}
                            <span style={{ color: 'var(--text-secondary)' }}>
                              ({m.vendorName || 'In-House'})
                            </span>
                          </div>
                          <div className="mono" style={{ whiteSpace: 'nowrap' }}>
                            {m.unit === 'kg'
                              ? formatKg(m.qtyProcessed)
                              : formatPieces(m.qtyProcessed)}{' '}
                            · {formatShortDate(m.activityDate)}
                          </div>
                        </div>
                      ))
                    )}
                    {lot.notes && (
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        Note: {lot.notes}
                      </div>
                    )}
                  </div>
                )}

                <div className="lot-footer">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onLogMoveForLot(lot)}
                  >
                    <ArrowRightLeft size={14} /> Log Move
                  </button>

                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setExpandedLotId(isExpanded ? null : lot.id)
                      }
                    >
                      {isExpanded ? 'Hide Flow' : `Flow (${lotMoves.length})`}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Edit ${lot.lotCode}`}
                      onClick={() => onEditLot(lot)}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Delete ${lot.lotCode}`}
                      onClick={() => onDeleteLot(lot)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
};
