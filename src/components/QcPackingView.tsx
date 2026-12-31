import React, { useMemo, useState } from 'react';
import { CheckCircle2, PackageCheck, ShieldCheck, X } from 'lucide-react';
import {
  computeBundleSplit,
  formatPieces,
  formatShortDate,
  todayIsoDate,
} from '../lib/format';
import { computeGoldenTally } from '../services/sdsAnalytics';
import type { ProductionLot } from '../types/domain';

interface QcPackingViewProps {
  lots: ProductionLot[];
  saving: boolean;
  onSaveQcAndPacking: (params: {
    lot: ProductionLot;
    adasPieces: number;
    packSize: number;
    qcDate: string;
    markDispatched: boolean;
    dispatchDate: string;
    notes: string;
  }) => Promise<void>;
}

export const QcPackingView: React.FC<QcPackingViewProps> = ({
  lots,
  saving,
  onSaveQcAndPacking,
}) => {
  const [filter, setFilter] = useState<'ready' | 'packed' | 'dispatched'>(
    'ready'
  );
  const [activeLot, setActiveLot] = useState<ProductionLot | null>(null);

  const [adasPieces, setAdasPieces] = useState('0');
  const [packSize, setPackSize] = useState('8');
  const [qcDate, setQcDate] = useState(todayIsoDate());
  const [markDispatched, setMarkDispatched] = useState(false);
  const [dispatchDate, setDispatchDate] = useState(todayIsoDate());
  const [notes, setNotes] = useState('');

  const filteredLots = useMemo(() => {
    if (filter === 'ready') {
      return lots.filter(
        (l) =>
          l.currentStage === 'returned_unit' ||
          l.currentStage === 'qc' ||
          l.currentStage === 'cutting'
      );
    }
    if (filter === 'packed') {
      return lots.filter((l) => l.currentStage === 'packing');
    }
    return lots.filter((l) => l.currentStage === 'dispatched');
  }, [lots, filter]);

  const openModal = (lot: ProductionLot, defaultDispatch = false) => {
    setActiveLot(lot);
    setAdasPieces(String(lot.adasPieces || 0));
    setPackSize(String(lot.packSize || 8));
    setQcDate(lot.qcDate || todayIsoDate());
    setMarkDispatched(defaultDispatch || lot.currentStage === 'packing');
    setDispatchDate(lot.dispatchDate || todayIsoDate());
    setNotes(lot.notes || '');
  };

  const preview = useMemo(() => {
    if (!activeLot) return null;
    const baseReturned = Math.max(
      0,
      activeLot.cutPieces - (activeLot.missingPieces || 0)
    );
    const adas = Math.min(baseReturned, Math.max(0, Math.round(Number(adasPieces) || 0)));
    const ready = Math.max(0, baseReturned - adas);
    const split = computeBundleSplit(ready, Math.max(1, Number(packSize) || 8));
    const tallySum =
      split.dispatchablePieces +
      split.loosePieces +
      adas +
      (activeLot.missingPieces || 0);
    return {
      cut: activeLot.cutPieces,
      missing: activeLot.missingPieces || 0,
      adas,
      ready,
      split,
      tallyOk: tallySum === activeLot.cutPieces,
    };
  }, [activeLot, adasPieces, packSize]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLot) return;
    await onSaveQcAndPacking({
      lot: activeLot,
      adasPieces: Math.max(0, Math.round(Number(adasPieces) || 0)),
      packSize: Math.max(1, Math.round(Number(packSize) || 8)),
      qcDate,
      markDispatched,
      dispatchDate,
      notes,
    });
    setActiveLot(null);
  };

  return (
    <>
      <div className="chip-row">
        <button
          type="button"
          className={`chip ${filter === 'ready' ? 'active' : ''}`}
          onClick={() => setFilter('ready')}
        >
          Ready for QC / Packing
        </button>
        <button
          type="button"
          className={`chip ${filter === 'packed' ? 'active' : ''}`}
          onClick={() => setFilter('packed')}
        >
          Packed (Awaiting Dispatch)
        </button>
        <button
          type="button"
          className={`chip ${filter === 'dispatched' ? 'active' : ''}`}
          onClick={() => setFilter('dispatched')}
        >
          Dispatched
        </button>
      </div>

      {filteredLots.length === 0 ? (
        <div className="card empty-state">
          <PackageCheck size={28} />
          <span>No lots in this QC / Packing queue right now.</span>
        </div>
      ) : (
        <div className="lot-grid">
          {filteredLots.map((lot) => {
            const tally = computeGoldenTally(lot);
            return (
              <article className="lot-card" key={lot.id}>
                <div className="lot-head">
                  <div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <span className="lot-code mono">Lot {lot.lotNo}</span>
                      <span className="badge badge-neutral mono">
                        Cat {lot.catalogRange}
                      </span>
                      <span
                        className={`badge ${
                          tally.isBalanced ? 'badge-green' : 'badge-red'
                        }`}
                      >
                        <ShieldCheck size={12} />{' '}
                        {tally.isBalanced
                          ? 'Tally Balanced'
                          : `Variance ${tally.variance}`}
                      </span>
                    </div>
                    <h3 className="lot-title">
                      {lot.color} · {lot.styleName}
                    </h3>
                    <div className="lot-buyer">
                      {lot.buyerName} · {lot.currentLocation}
                    </div>
                  </div>
                </div>

                <div className="lot-metrics">
                  <div>
                    <div className="lot-metric-label">Cut Pcs</div>
                    <div className="lot-metric-val tabular">
                      {formatPieces(lot.cutPieces)}
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Dispatchable</div>
                    <div
                      className="lot-metric-val tabular"
                      style={{ color: 'var(--status-green)' }}
                    >
                      {formatPieces(lot.dispatchablePieces)}{' '}
                      <span style={{ fontSize: '11px', fontWeight: 500 }}>
                        ({lot.packedBoxes}×{lot.packSize})
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Miss / Adas / Loose</div>
                    <div className="lot-metric-val tabular">
                      {lot.missingPieces} / {lot.adasPieces} / {lot.loosePieces}
                    </div>
                  </div>
                </div>

                <div className="lot-footer">
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {lot.dispatchDate
                      ? `Dispatched ${formatShortDate(lot.dispatchDate)}`
                      : lot.qcDate
                      ? `QC ${formatShortDate(lot.qcDate)}`
                      : `Cut ${formatShortDate(lot.cuttingDate)}`}
                  </span>
                  {lot.currentStage === 'packing' ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openModal(lot, true)}
                    >
                      <CheckCircle2 size={14} /> Mark Dispatched
                    </button>
                  ) : lot.currentStage !== 'dispatched' ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openModal(lot, false)}
                    >
                      Log QC (Adas) &amp; Pack
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openModal(lot, true)}
                    >
                      Edit
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* QC / Adas / Packing / Dispatch Modal */}
      {activeLot && preview && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-sheet" onSubmit={handleSubmit}>
            <div className="modal-header">
              <h2 className="modal-title">
                QC, Packing &amp; Tally — Lot {activeLot.lotNo} (
                {activeLot.color})
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setActiveLot(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="qc-adas">Adas Pieces (QC Rejects) *</label>
                  <input
                    id="qc-adas"
                    type="number"
                    min={0}
                    max={preview.cut - preview.missing}
                    required
                    value={adasPieces}
                    onChange={(e) => setAdasPieces(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="qc-pack">Box / Bundle Size (pcs) *</label>
                  <input
                    id="qc-pack"
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={packSize}
                    onChange={(e) => setPackSize(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="qc-date">QC / Packing Date *</label>
                  <input
                    id="qc-date"
                    type="date"
                    required
                    value={qcDate}
                    onChange={(e) => setQcDate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '26px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={markDispatched}
                      onChange={(e) => setMarkDispatched(e.target.checked)}
                      style={{ width: '18px', height: '18px', minHeight: 'auto' }}
                    />
                    <span>Mark Dispatched to Customer</span>
                  </label>
                </div>
                {markDispatched && (
                  <div className="field full">
                    <label htmlFor="qc-dsp-date">Dispatch Date *</label>
                    <input
                      id="qc-dsp-date"
                      type="date"
                      required
                      value={dispatchDate}
                      onChange={(e) => setDispatchDate(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {/* Golden Tally Live Preview */}
              <div className="calc-preview">
                <div>
                  <div className="lot-metric-label">Dispatchable Boxes</div>
                  <div
                    className="mono"
                    style={{
                      fontWeight: 800,
                      fontSize: '15px',
                      color: 'var(--status-green)',
                    }}
                  >
                    {formatPieces(preview.split.dispatchablePieces)}
                  </div>
                  <div className="field-hint">
                    {preview.split.bundles} boxes × {preview.split.bundleSize} pcs
                  </div>
                </div>
                <div>
                  <div className="lot-metric-label">Loose Pieces</div>
                  <div
                    className="mono"
                    style={{
                      fontWeight: 800,
                      fontSize: '15px',
                      color: 'var(--status-amber)',
                    }}
                  >
                    {formatPieces(preview.split.loosePieces)}
                  </div>
                  <div className="field-hint">
                    Remainder &lt; {preview.split.bundleSize} pcs
                  </div>
                </div>
                <div>
                  <div className="lot-metric-label">Golden Tally Check</div>
                  <div
                    className="mono"
                    style={{
                      fontWeight: 800,
                      fontSize: '13.5px',
                      color: preview.tallyOk
                        ? 'var(--status-green)'
                        : 'var(--status-red)',
                    }}
                  >
                    {preview.split.dispatchablePieces} + {preview.split.loosePieces}{' '}
                    + {preview.adas} + {preview.missing} = {preview.cut}
                  </div>
                  <div className="field-hint">
                    Packed + Loose + Adas + Missing = Cut
                  </div>
                </div>
              </div>

              <div className="field">
                <label htmlFor="qc-notes">Notes (Optional)</label>
                <textarea
                  id="qc-notes"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setActiveLot(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : markDispatched
                  ? 'Save & Mark Dispatched'
                  : 'Save QC & Packing'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
