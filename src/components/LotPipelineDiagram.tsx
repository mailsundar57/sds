import React, { useMemo } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Factory,
  PackageCheck,
  Scale,
  Scissors,
} from 'lucide-react';
import {
  formatKg,
  formatPieces,
  formatShortDate,
} from '../lib/format';
import {
  getCuttingOrder,
  isPostCuttingStage,
} from '../services/analyticsService';
import type {
  MovementRecord,
  ProductionLot,
  WorkflowStage,
} from '../types/domain';

interface LotPipelineDiagramProps {
  lot: ProductionLot;
  stages: WorkflowStage[];
  movements: MovementRecord[];
  compact?: boolean;
  onLogMoveForLot?: (lot: ProductionLot) => void;
}

type NodeState = 'completed' | 'current' | 'upcoming';

export const LotPipelineDiagram: React.FC<LotPipelineDiagramProps> = ({
  lot,
  stages,
  movements,
  compact = false,
  onLogMoveForLot,
}) => {
  const orderedStages = useMemo(() => {
    const active = stages
      .filter((s) => s.isActive)
      .sort((a, b) => a.order - b.order);

    // If the lot started from ready fabric, start the flow at Fabric Store (or Cutting)
    if (lot.startSource === 'fabric') {
      const fabIdx = active.findIndex(
        (s) =>
          s.code.toUpperCase() === 'FAB' ||
          s.name.toLowerCase().includes('fabric')
      );
      if (fabIdx >= 0) {
        return active.slice(fabIdx);
      }
      const cutOrder = getCuttingOrder(active);
      return active.filter((s) => s.order >= cutOrder);
    }

    return active;
  }, [stages, lot.startSource]);

  const lotMoves = useMemo(
    () =>
      movements
        .filter((m) => m.lotId === lot.id || m.lotCode === lot.lotCode)
        .sort((a, b) => b.activityDate.localeCompare(a.activityDate)),
    [movements, lot.id, lot.lotCode]
  );

  const currentIdx = useMemo(() => {
    const byId = orderedStages.findIndex((s) => s.id === lot.currentStageId);
    if (byId >= 0) return byId;
    const byName = orderedStages.findIndex(
      (s) => s.name.toLowerCase() === lot.currentStageName.toLowerCase()
    );
    if (byName >= 0) return byName;
    if (lot.status === 'dispatched') return orderedStages.length - 1;
    return 0;
  }, [orderedStages, lot.currentStageId, lot.currentStageName, lot.status]);

  const cuttingIdx = useMemo(() => {
    return orderedStages.findIndex(
      (s) => s.code.toUpperCase() === 'CUT' || s.name.toLowerCase().includes('cut')
    );
  }, [orderedStages]);

  const hasCrossedCutting = cuttingIdx >= 0 && currentIdx >= cuttingIdx;
  const progressPct =
    orderedStages.length > 1
      ? Math.round((currentIdx / (orderedStages.length - 1)) * 100)
      : 100;

  if (orderedStages.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '20px' }}>
        <span>No active workflow stages configured.</span>
      </div>
    );
  }

  return (
    <div className={`lot-flow-shell ${compact ? 'compact' : ''}`}>
      {/* Lot Current Status Header */}
      <div className="lot-flow-summary">
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              flexWrap: 'wrap',
            }}
          >
            <span className="mono" style={{ fontWeight: 800, color: 'var(--accent-copper)' }}>
              {lot.lotCode}
            </span>
            <span
              className={`badge ${
                lot.startSource === 'yarn' ? 'badge-amber' : 'badge-blue'
              }`}
            >
              {lot.startSource === 'yarn' ? 'Yarn → Garment' : 'Fabric → Garment'}
            </span>
            <span
              className={`badge ${
                hasCrossedCutting ? 'badge-green' : 'badge-neutral'
              }`}
            >
              {hasCrossedCutting ? (
                <>
                  <Scissors size={11} /> Tracking in Pieces (pcs)
                </>
              ) : (
                <>
                  <Scale size={11} /> Tracking in Weight (kg)
                </>
              )}
            </span>
          </div>
          <div style={{ fontWeight: 700, fontSize: '14.5px', marginTop: '3px' }}>
            {lot.styleName}{' '}
            <span style={{ fontWeight: 500, color: 'var(--text-secondary)' }}>
              · {lot.buyerName} ({lot.color || 'Standard'})
            </span>
          </div>
        </div>

        <div className="lot-flow-right">
          <div className="lot-flow-here-pill">
            {lot.currentLocationType === 'vendor' ? (
              <Building2 size={14} color="var(--accent-copper)" />
            ) : (
              <Factory size={14} color="var(--bg-ink)" />
            )}
            <span>
              Now at <strong>{lot.currentStageName}</strong>
              {lot.currentVendorName
                ? ` · ${lot.currentVendorName}`
                : ' · In-House'}
            </span>
            <span className="mono" style={{ color: 'var(--text-muted)' }}>
              ({progressPct}%)
            </span>
          </div>

          {onLogMoveForLot && lot.status !== 'dispatched' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onLogMoveForLot(lot)}
            >
              Log Next Move <ArrowRight size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Phase Legend (kg -> Cutting -> pieces) */}
      <div className="flow-phase-legend">
        <span className="flow-legend-item">
          <span className="flow-dot completed" /> Completed
        </span>
        <span className="flow-legend-item">
          <span className="flow-dot current-internal" /> Current (In-House)
        </span>
        <span className="flow-legend-item">
          <span className="flow-dot current-vendor" /> Current (Outside Vendor)
        </span>
        <span className="flow-legend-item">
          <span className="flow-dot upcoming" /> Upcoming
        </span>
        <span className="flow-legend-divider">
          Weight (<strong>kg</strong>) before Cutting → Always <strong>Pieces (pcs)</strong> from Cutting onward
        </span>
      </div>

      {/* Visual Connected Flow Diagram */}
      <div className="flow-diagram-scroll" role="list" aria-label={`Pipeline flow for ${lot.lotCode}`}>
        {orderedStages.map((stage, idx) => {
          const isDispatchedEnd =
            lot.status === 'dispatched' && idx === orderedStages.length - 1;
          const state: NodeState =
            idx < currentIdx || isDispatchedEnd
              ? 'completed'
              : idx === currentIdx
              ? 'current'
              : 'upcoming';

          const postCut = isPostCuttingStage(stage, orderedStages);
          const isCutBoundary = idx === cuttingIdx && idx > 0;
          const stageMove = lotMoves.find(
            (m) =>
              m.stageId === stage.id ||
              m.stageName.toLowerCase() === stage.name.toLowerCase()
          );

          const locType =
            state === 'current'
              ? lot.currentLocationType
              : stageMove?.locationType || stage.defaultLocationType;

          const vendorLabel =
            state === 'current' && lot.currentVendorName
              ? lot.currentVendorName
              : stageMove?.vendorName ||
                (locType === 'vendor' ? 'Outside Vendor' : 'In-House');

          let metricText = '';
          if (postCut) {
            if (stageMove && stageMove.unit === 'pieces') {
              metricText = formatPieces(stageMove.qtyProcessed);
            } else if (stage.code.toUpperCase() === 'CUT') {
              metricText = formatPieces(lot.cutPieces || lot.targetPieces);
            } else if (
              stage.category === 'dispatch' ||
              stage.code.toUpperCase() === 'PCK'
            ) {
              metricText =
                lot.dispatchablePieces > 0
                  ? formatPieces(lot.dispatchablePieces)
                  : formatPieces(lot.cutPieces || lot.targetPieces);
            } else {
              metricText = formatPieces(lot.cutPieces || lot.targetPieces);
            }
          } else {
            if (stageMove && stageMove.unit === 'kg') {
              metricText = formatKg(stageMove.qtyProcessed);
            } else {
              metricText = formatKg(lot.actualMaterialKg || lot.plannedMaterialKg);
            }
          }

          return (
            <React.Fragment key={stage.id}>
              {isCutBoundary && (
                <div className="flow-unit-gate" title="Unit switches from kg to pieces at Cutting">
                  <span className="mono">kg</span>
                  <ArrowRight size={12} />
                  <span className="mono">pcs</span>
                </div>
              )}

              <div
                role="listitem"
                className={`flow-node ${state} ${
                  state === 'current' ? `loc-${locType}` : ''
                }`}
              >
                {/* Connector line to next node */}
                {idx < orderedStages.length - 1 && (
                  <div
                    className={`flow-connector ${
                      idx < currentIdx ? 'done' : ''
                    }`}
                    aria-hidden="true"
                  />
                )}

                <div className="flow-node-top">
                  <div className="flow-node-circle">
                    {state === 'completed' ? (
                      <Check size={14} strokeWidth={2.8} />
                    ) : state === 'current' ? (
                      locType === 'vendor' ? (
                        <Building2 size={14} />
                      ) : (
                        <Factory size={14} />
                      )
                    ) : (
                      <Clock size={13} />
                    )}
                  </div>
                  <span className="mono flow-node-code">{stage.code}</span>
                  <span
                    className={`flow-unit-tag mono ${postCut ? 'pcs' : 'kg'}`}
                  >
                    {postCut ? 'pcs' : 'kg'}
                  </span>
                </div>

                <div className="flow-node-name">{stage.name}</div>

                <div className="flow-node-party" title={vendorLabel}>
                  {vendorLabel}
                </div>

                <div className="flow-node-metric mono">
                  {state === 'upcoming' ? `Est. ${metricText}` : metricText}
                </div>

                {state === 'current' && (
                  <div className="flow-here-tag">
                    {lot.status === 'at_vendor' ? 'AT VENDOR NOW' : 'IN PROGRESS'}
                  </div>
                )}

                {state === 'completed' && stageMove && (
                  <div className="flow-node-date mono">
                    {formatShortDate(stageMove.activityDate)}
                    {stageMove.rejectedQty > 0
                      ? ` · ${stageMove.rejectedQty} Adas`
                      : ''}
                    {(stageMove.looseQty || 0) > 0
                      ? ` · ${stageMove.looseQty} Loose`
                      : ''}
                  </div>
                )}

                {isDispatchedEnd && (
                  <div className="flow-here-tag done">
                    <PackageCheck size={11} /> DISPATCHED
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
