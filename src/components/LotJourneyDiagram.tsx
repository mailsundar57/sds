import React, { useMemo } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Factory,
  PackageCheck,
  Scissors,
} from 'lucide-react';
import { formatKg, formatPieces, formatShortDate } from '../lib/format';
import { computeGoldenTally } from '../services/sdsAnalytics';
import type { ProductionLot, VendorJob } from '../types/domain';

interface LotJourneyDiagramProps {
  lot: ProductionLot;
  vendorJobs: VendorJob[];
}

interface JourneyNode {
  key: string;
  code: string;
  title: string;
  party: string;
  unit: 'kg' | 'pcs';
  metric: string;
  subline?: string;
  state: 'completed' | 'current' | 'upcoming';
  locType: 'internal' | 'vendor';
  isCutBoundary?: boolean;
  badgeText?: string;
}

const PROC_CODE: Record<VendorJob['processType'], string> = {
  embroidery: 'EMB',
  printing: 'PRT',
  stitching: 'STH',
};

const PROC_NAME: Record<VendorJob['processType'], string> = {
  embroidery: 'Embroidery',
  printing: 'Printing',
  stitching: 'Stitching',
};

export const LotJourneyDiagram: React.FC<LotJourneyDiagramProps> = ({
  lot,
  vendorJobs,
}) => {
  const lotJobs = useMemo(
    () =>
      vendorJobs
        .filter((j) => j.lotId === lot.id || j.lotNo === lot.lotNo)
        .sort((a, b) => a.sequence - b.sequence),
    [vendorJobs, lot.id, lot.lotNo]
  );

  const tally = useMemo(() => computeGoldenTally(lot), [lot]);

  const nodes = useMemo<JourneyNode[]>(() => {
    const list: JourneyNode[] = [];

    // 1. Fabric Godown (kg)
    list.push({
      key: 'godown',
      code: 'FAB',
      title: 'Fabric Godown',
      party: `${lot.fabricSerialNo} · ${lot.cuttingUnit}`,
      unit: 'kg',
      metric: formatKg(lot.issuedKg),
      subline: `${lot.color} (${lot.gsm})`,
      state: 'completed',
      locType: 'internal',
    });

    // 2. Cutting (kg -> pcs gate)
    const isAtCutting = lot.currentStage === 'cutting';
    list.push({
      key: 'cutting',
      code: 'CUT',
      title: 'Cutting',
      party: lot.cuttingUnit,
      unit: 'pcs',
      metric: formatPieces(lot.cutPieces),
      subline: lot.cuttingDate ? formatShortDate(lot.cuttingDate) : undefined,
      state: isAtCutting ? 'current' : 'completed',
      locType: 'internal',
      isCutBoundary: true,
      badgeText: isAtCutting ? 'READY FOR VENDOR' : undefined,
    });

    // 3. Dynamic Vendor Hops (actual order this lot went through!)
    if (lotJobs.length > 0) {
      lotJobs.forEach((job) => {
        const isCurrent = job.status === 'at_vendor';
        list.push({
          key: job.id,
          code: PROC_CODE[job.processType],
          title: PROC_NAME[job.processType],
          party: job.vendorName,
          unit: 'pcs',
          metric:
            job.status === 'at_vendor'
              ? formatPieces(job.givenPieces)
              : formatPieces(job.receivedPieces),
          subline:
            job.status === 'transferred'
              ? `→ Direct to ${job.transferredToVendorName}${
                  job.missingPieces > 0 ? ` (${job.missingPieces} miss)` : ''
                }`
              : job.status === 'received'
              ? `${formatShortDate(job.dateReceived)}${
                  job.missingPieces > 0 ? ` · ${job.missingPieces} missing` : ''
                }`
              : `Given ${formatShortDate(job.dateGiven)}`,
          state: isCurrent ? 'current' : 'completed',
          locType: 'vendor',
          badgeText: isCurrent ? 'AT VENDOR NOW' : undefined,
        });
      });
    } else if (lot.currentStage === 'cutting') {
      list.push({
        key: 'vendor-upcoming',
        code: 'VND',
        title: 'Embroidery / Printing / Stitching',
        party: 'Flexible vendor route',
        unit: 'pcs',
        metric: `Est. ${formatPieces(lot.cutPieces)}`,
        state: 'upcoming',
        locType: 'vendor',
      });
    }

    // 4. Checking / QC (Adas)
    const qcDone =
      lot.currentStage === 'packing' || lot.currentStage === 'dispatched';
    const qcCurrent =
      lot.currentStage === 'returned_unit' || lot.currentStage === 'qc';
    list.push({
      key: 'qc',
      code: 'QCK',
      title: 'Checking / QC',
      party: lot.cuttingUnit,
      unit: 'pcs',
      metric: qcDone
        ? `${lot.adasPieces} Adas`
        : formatPieces(lot.availablePieces || lot.cutPieces),
      subline: lot.qcDate ? formatShortDate(lot.qcDate) : 'Count Adas rejects',
      state: qcDone ? 'completed' : qcCurrent ? 'current' : 'upcoming',
      locType: 'internal',
      badgeText: qcCurrent ? 'READY FOR QC' : undefined,
    });

    // 5. Packing (Boxes + Loose)
    const packDone = lot.currentStage === 'dispatched';
    const packCurrent = lot.currentStage === 'packing';
    list.push({
      key: 'packing',
      code: 'PCK',
      title: 'Packing',
      party: `${lot.packSize} pcs / box`,
      unit: 'pcs',
      metric:
        lot.dispatchablePieces > 0
          ? `${lot.packedBoxes} boxes (${lot.dispatchablePieces})`
          : `Est. ${formatPieces(lot.availablePieces || lot.cutPieces)}`,
      subline:
        packDone || packCurrent
          ? `${lot.loosePieces} Loose pcs`
          : undefined,
      state: packDone ? 'completed' : packCurrent ? 'current' : 'upcoming',
      locType: 'internal',
      badgeText: packCurrent ? 'PACKED · READY' : undefined,
    });

    // 6. Customer Dispatch
    const isDispatched = lot.currentStage === 'dispatched';
    list.push({
      key: 'dispatch',
      code: 'DSP',
      title: 'Dispatched',
      party: lot.buyerName,
      unit: 'pcs',
      metric: isDispatched
        ? formatPieces(lot.dispatchablePieces)
        : formatPieces(lot.cutPieces),
      subline: lot.dispatchDate
        ? formatShortDate(lot.dispatchDate)
        : 'Pending dispatch',
      state: isDispatched ? 'completed' : 'upcoming',
      locType: 'internal',
      badgeText: isDispatched ? 'DISPATCHED' : undefined,
    });

    return list;
  }, [lot, lotJobs]);

  return (
    <div className="lot-flow-shell">
      <div className="lot-flow-summary">
        <div>
          <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="mono" style={{ fontWeight: 800, color: 'var(--accent-copper)' }}>
              Lot {lot.lotNo}
            </span>
            <span className="badge badge-neutral mono">Cat {lot.catalogRange}</span>
            <span className="badge badge-blue">
              <Scissors size={11} /> Always pcs after Cutting
            </span>
            <span className={`badge ${tally.isBalanced ? 'badge-green' : 'badge-red'}`}>
              Tally: {tally.dispatchable} + {tally.loose}L + {tally.adas}A + {tally.missing}M = {tally.cut}
            </span>
          </div>
          <div style={{ fontWeight: 700, fontSize: '14.5px', marginTop: '3px' }}>
            {lot.color} · {lot.styleName}{' '}
            <span style={{ fontWeight: 500, color: 'var(--text-secondary)' }}>
              ({lot.buyerName})
            </span>
          </div>
        </div>

        <div className="lot-flow-here-pill">
          {lot.currentVendorName ? (
            <Building2 size={14} color="var(--accent-copper)" />
          ) : (
            <Factory size={14} color="var(--bg-ink)" />
          )}
          <span>
            Now: <strong>{lot.currentLocation}</strong>
          </span>
        </div>
      </div>

      <div className="flow-diagram-scroll" role="list">
        {nodes.map((node, idx) => (
          <React.Fragment key={node.key}>
            {node.isCutBoundary && (
              <div className="flow-unit-gate" title="Unit switches from kg to pieces at Cutting">
                <span className="mono">kg</span>
                <ArrowRight size={12} />
                <span className="mono">pcs</span>
              </div>
            )}

            <div
              role="listitem"
              className={`flow-node ${node.state} ${
                node.state === 'current' ? `loc-${node.locType}` : ''
              }`}
            >
              {idx < nodes.length - 1 && (
                <div
                  className={`flow-connector ${
                    node.state === 'completed' ? 'done' : ''
                  }`}
                />
              )}
              <div className="flow-node-top">
                <div className="flow-node-circle">
                  {node.state === 'completed' ? (
                    <Check size={14} strokeWidth={2.8} />
                  ) : node.state === 'current' ? (
                    node.locType === 'vendor' ? (
                      <Building2 size={14} />
                    ) : (
                      <Factory size={14} />
                    )
                  ) : (
                    <Clock size={13} />
                  )}
                </div>
                <span className="mono flow-node-code">{node.code}</span>
                <span className={`flow-unit-tag mono ${node.unit}`}>
                  {node.unit}
                </span>
              </div>
              <div className="flow-node-name">{node.title}</div>
              <div className="flow-node-party" title={node.party}>
                {node.party}
              </div>
              <div className="flow-node-metric mono">{node.metric}</div>
              {node.subline && (
                <div className="flow-node-date mono">{node.subline}</div>
              )}
              {node.badgeText && (
                <div
                  className={`flow-here-tag ${
                    node.badgeText === 'DISPATCHED' ? 'done' : ''
                  }`}
                >
                  {node.badgeText === 'DISPATCHED' && <PackageCheck size={11} />}
                  {node.badgeText}
                </div>
              )}
            </div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
