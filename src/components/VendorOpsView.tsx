import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Send,
  X,
} from 'lucide-react';
import {
  formatPieces,
  formatShortDate,
  isOverdue,
  todayIsoDate,
} from '../lib/format';
import {
  FACTORY_UNITS,
  type FactoryUnit,
  type ProductionLot,
  type Vendor,
  type VendorJob,
  type VendorProcessType,
} from '../types/domain';

interface VendorOpsViewProps {
  lots: ProductionLot[];
  vendorJobs: VendorJob[];
  vendors: Vendor[];
  defaultUnit: FactoryUnit;
  userEmail: string;
  saving: boolean;
  onDispatchToVendor: (params: {
    lot: ProductionLot;
    processType: VendorProcessType;
    vendor: Vendor;
    givenPieces: number;
    dateGiven: string;
    expectedReturnDate: string;
    expectedReturnUnit: string;
    sequence: number;
    notes: string;
    createdByEmail: string;
  }) => Promise<void>;
  onTransferDirect: (params: {
    currentJob: VendorJob;
    lot: ProductionLot;
    currentVendorDebitRate: number;
    nextProcessType: VendorProcessType;
    nextVendor: Vendor;
    piecesTransferred: number;
    transferDate: string;
    expectedReturnDate: string;
    expectedReturnUnit: string;
    notes: string;
    createdByEmail: string;
  }) => Promise<void>;
  onReceiveAtUnit: (params: {
    currentJob: VendorJob;
    lot: ProductionLot;
    vendorDebitRate: number;
    receivedPieces: number;
    dateReceived: string;
    returnedUnit: FactoryUnit;
    notes: string;
  }) => Promise<void>;
}

const PROCESS_LABELS: Record<VendorProcessType, string> = {
  embroidery: 'Embroidery',
  printing: 'Printing',
  stitching: 'Stitching Section',
};

function matchingVendors(vendors: Vendor[], process: VendorProcessType): Vendor[] {
  const map: Record<VendorProcessType, Vendor['vendorType']> = {
    embroidery: 'embroidery',
    printing: 'printing',
    stitching: 'stitching_section',
  };
  return vendors.filter((v) => v.isActive && v.vendorType === map[process]);
}

export const VendorOpsView: React.FC<VendorOpsViewProps> = ({
  lots,
  vendorJobs,
  vendors,
  defaultUnit,
  userEmail,
  saving,
  onDispatchToVendor,
  onTransferDirect,
  onReceiveAtUnit,
}) => {
  const [dispatchLot, setDispatchLot] = useState<ProductionLot | null>(null);
  const [transferJob, setTransferJob] = useState<VendorJob | null>(null);
  const [receiveJob, setReceiveJob] = useState<VendorJob | null>(null);

  // Shared modal fields
  const [processType, setProcessType] =
    useState<VendorProcessType>('stitching');
  const [vendorId, setVendorId] = useState('');
  const [piecesCount, setPiecesCount] = useState('');
  const [actionDate, setActionDate] = useState(todayIsoDate());
  const [expectedReturnDate, setExpectedReturnDate] = useState('');
  const [expectedReturnUnit, setExpectedReturnUnit] = useState<string>('');
  const [returnedUnit, setReturnedUnit] = useState<FactoryUnit>(defaultUnit);
  const [notes, setNotes] = useState('');

  const readyToDispatchLots = useMemo(
    () =>
      lots.filter(
        (l) =>
          l.currentStage === 'cutting' || l.currentStage === 'returned_unit'
      ),
    [lots]
  );

  const activeJobs = useMemo(
    () => vendorJobs.filter((j) => j.status === 'at_vendor'),
    [vendorJobs]
  );

  const recentClosedJobs = useMemo(
    () => vendorJobs.filter((j) => j.status !== 'at_vendor').slice(0, 20),
    [vendorJobs]
  );

  const openDispatch = (lot: ProductionLot) => {
    const defaultProc: VendorProcessType = 'stitching';
    const vList = matchingVendors(vendors, defaultProc);
    setDispatchLot(lot);
    setProcessType(defaultProc);
    setVendorId(vList[0]?.id || '');
    setPiecesCount(String(lot.availablePieces || lot.cutPieces));
    setActionDate(todayIsoDate());
    setExpectedReturnDate('');
    setExpectedReturnUnit('');
    setNotes('');
  };

  const handleProcessChange = (nextProc: VendorProcessType) => {
    setProcessType(nextProc);
    const vList = matchingVendors(vendors, nextProc);
    setVendorId(vList[0]?.id || '');
  };

  const openTransfer = (job: VendorJob) => {
    const nextProc: VendorProcessType =
      job.processType === 'embroidery'
        ? 'stitching'
        : job.processType === 'stitching'
        ? 'printing'
        : 'stitching';
    const vList = matchingVendors(vendors, nextProc);
    setTransferJob(job);
    setProcessType(nextProc);
    setVendorId(vList[0]?.id || '');
    setPiecesCount(String(job.givenPieces));
    setActionDate(todayIsoDate());
    setExpectedReturnDate('');
    setExpectedReturnUnit('');
    setNotes('');
  };

  const openReceive = (job: VendorJob) => {
    setReceiveJob(job);
    setPiecesCount(String(job.givenPieces));
    setActionDate(todayIsoDate());
    setReturnedUnit(
      (job.expectedReturnUnit as FactoryUnit) || defaultUnit
    );
    setNotes('');
  };

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchLot) return;
    const vn = vendors.find((v) => v.id === vendorId);
    if (!vn) return;
    const priorCount = vendorJobs.filter((j) => j.lotId === dispatchLot.id).length;

    await onDispatchToVendor({
      lot: dispatchLot,
      processType,
      vendor: vn,
      givenPieces: Math.max(0, Math.round(Number(piecesCount) || 0)),
      dateGiven: actionDate,
      expectedReturnDate,
      expectedReturnUnit,
      sequence: priorCount + 1,
      notes,
      createdByEmail: userEmail,
    });
    setDispatchLot(null);
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferJob) return;
    const lot = lots.find((l) => l.id === transferJob.lotId);
    const nextVn = vendors.find((v) => v.id === vendorId);
    const curVn = vendors.find((v) => v.id === transferJob.vendorId);
    if (!lot || !nextVn) return;

    await onTransferDirect({
      currentJob: transferJob,
      lot,
      currentVendorDebitRate: curVn?.debitRatePerPieceInr || 0,
      nextProcessType: processType,
      nextVendor: nextVn,
      piecesTransferred: Math.max(0, Math.round(Number(piecesCount) || 0)),
      transferDate: actionDate,
      expectedReturnDate,
      expectedReturnUnit,
      notes,
      createdByEmail: userEmail,
    });
    setTransferJob(null);
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveJob) return;
    const lot = lots.find((l) => l.id === receiveJob.lotId);
    const curVn = vendors.find((v) => v.id === receiveJob.vendorId);
    if (!lot) return;

    await onReceiveAtUnit({
      currentJob: receiveJob,
      lot,
      vendorDebitRate: curVn?.debitRatePerPieceInr || 0,
      receivedPieces: Math.max(0, Math.round(Number(piecesCount) || 0)),
      dateReceived: actionDate,
      returnedUnit,
      notes,
    });
    setReceiveJob(null);
  };

  const procVendors = matchingVendors(vendors, processType);
  const receiveMissingPreview = receiveJob
    ? Math.max(0, receiveJob.givenPieces - (Number(piecesCount) || 0))
    : 0;
  const transferMissingPreview = transferJob
    ? Math.max(0, transferJob.givenPieces - (Number(piecesCount) || 0))
    : 0;

  return (
    <>
      {/* 1. Currently at Outside Vendors */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Currently at Outside Vendors ({activeJobs.length})
            </h2>
            <p className="card-subtitle">
              Transfer directly to the next vendor (e.g., Embroidery →
              Stitching) OR receive &amp; count into Unit 1–4
            </p>
          </div>
        </div>

        {activeJobs.length === 0 ? (
          <div className="empty-state">
            <Building2 size={26} />
            <span>No lots currently outside at Embroidery, Printing, or Stitching.</span>
          </div>
        ) : (
          <div className="lot-grid">
            {activeJobs.map((job) => {
              const late =
                job.expectedReturnDate && isOverdue(job.expectedReturnDate);
              return (
                <article className="lot-card" key={job.id}>
                  <div className="lot-head">
                    <div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <span className="lot-code mono">Lot {job.lotNo}</span>
                        <span className="badge badge-copper">
                          {PROCESS_LABELS[job.processType]}
                        </span>
                        {late && <span className="badge badge-red">Overdue</span>}
                      </div>
                      <h3 className="lot-title">{job.vendorName}</h3>
                      <div className="lot-buyer">
                        {job.color} · Cat {job.catalogRange}
                      </div>
                    </div>
                    <strong className="mono">
                      {formatPieces(job.givenPieces)}
                    </strong>
                  </div>

                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                    Given: <strong>{formatShortDate(job.dateGiven)}</strong>
                    {job.expectedReturnDate
                      ? ` · Expected: ${formatShortDate(job.expectedReturnDate)}`
                      : ''}
                    {job.expectedReturnUnit
                      ? ` → ${job.expectedReturnUnit}`
                      : ''}
                  </div>

                  <div className="lot-footer" style={{ flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openTransfer(job)}
                    >
                      Transfer Next Vendor <ArrowRight size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openReceive(job)}
                    >
                      <CheckCircle2 size={14} /> Receive at Unit
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Cut / Returned Lots Ready to Send to Vendor */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Ready to Dispatch to Vendor ({readyToDispatchLots.length})
            </h2>
            <p className="card-subtitle">
              Send any Lot Number (whole color) to Embroidery, Printing, or a
              Stitching Section
            </p>
          </div>
        </div>

        {readyToDispatchLots.length === 0 ? (
          <div className="empty-state">
            <span>No cut lots waiting for vendor dispatch right now.</span>
          </div>
        ) : (
          <div className="lot-grid">
            {readyToDispatchLots.map((lot) => (
              <article className="lot-card" key={lot.id}>
                <div className="lot-head">
                  <div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <span className="lot-code mono">Lot {lot.lotNo}</span>
                      <span className="badge badge-neutral mono">
                        Cat {lot.catalogRange}
                      </span>
                      <span className="badge badge-blue">
                        {lot.currentStage === 'cutting'
                          ? 'Fresh Cut'
                          : 'Returned to Unit'}
                      </span>
                    </div>
                    <h3 className="lot-title">
                      {lot.color} · {lot.styleName}
                    </h3>
                    <div className="lot-buyer">
                      {lot.cuttingUnit} · Available:{' '}
                      <strong>
                        {formatPieces(lot.availablePieces || lot.cutPieces)}
                      </strong>
                    </div>
                  </div>
                </div>
                <div className="lot-footer">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openDispatch(lot)}
                  >
                    <Send size={14} /> Send to Vendor
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 3. Recent Completed / Transferred Hand-offs */}
      {recentClosedJobs.length > 0 && (
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Vendor Hand-offs &amp; Returns</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lot / Color</th>
                  <th>Process &amp; Vendor</th>
                  <th>Given</th>
                  <th>Received</th>
                  <th>Missing</th>
                  <th>Outcome</th>
                </tr>
              </thead>
              <tbody>
                {recentClosedJobs.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <strong className="mono">{j.lotNo}</strong> · {j.color}
                    </td>
                    <td>
                      <span className="badge badge-neutral">
                        {PROCESS_LABELS[j.processType]}
                      </span>{' '}
                      {j.vendorName}
                    </td>
                    <td className="mono">{j.givenPieces}</td>
                    <td className="mono">{j.receivedPieces}</td>
                    <td>
                      {j.missingPieces > 0 ? (
                        <span className="badge badge-red mono">
                          {j.missingPieces} missing
                        </span>
                      ) : (
                        <span className="badge badge-green">0</span>
                      )}
                    </td>
                    <td style={{ fontSize: '12.5px' }}>
                      {j.status === 'transferred'
                        ? `→ ${j.transferredToVendorName}`
                        : `Returned to ${j.returnedUnit || 'Unit'} (${formatShortDate(
                            j.dateReceived
                          )})`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal 1: Dispatch to Vendor */}
      {dispatchLot && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-sheet" onSubmit={handleDispatchSubmit}>
            <div className="modal-header">
              <h2 className="modal-title">
                Send Lot {dispatchLot.lotNo} ({dispatchLot.color}) to Vendor
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setDispatchLot(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label>Choose Process *</label>
                <div className="segmented" style={{ width: '100%' }}>
                  {(['embroidery', 'printing', 'stitching'] as VendorProcessType[]).map(
                    (p) => (
                      <button
                        key={p}
                        type="button"
                        style={{ flex: 1 }}
                        className={`segmented-btn ${
                          processType === p ? 'active' : ''
                        }`}
                        onClick={() => handleProcessChange(p)}
                      >
                        {PROCESS_LABELS[p]}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="vo-vendor">Select Vendor / Section *</label>
                  <select
                    id="vo-vendor"
                    required
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                  >
                    <option value="">Choose specialized vendor...</option>
                    {procVendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.location || 'Local'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="vo-pcs">Pieces Given (pcs) *</label>
                  <input
                    id="vo-pcs"
                    type="number"
                    min={1}
                    required
                    value={piecesCount}
                    onChange={(e) => setPiecesCount(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="vo-date">Date Given *</label>
                  <input
                    id="vo-date"
                    type="date"
                    required
                    value={actionDate}
                    onChange={(e) => setActionDate(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="vo-exp-date">
                    Expected Return Date (Optional)
                  </label>
                  <input
                    id="vo-exp-date"
                    type="date"
                    value={expectedReturnDate}
                    onChange={(e) => setExpectedReturnDate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="vo-exp-unit">
                    Expected Return Unit (Optional)
                  </label>
                  <select
                    id="vo-exp-unit"
                    value={expectedReturnUnit}
                    onChange={(e) => setExpectedReturnUnit(e.target.value)}
                  >
                    <option value="">Not specified</option>
                    {FACTORY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field full">
                  <label htmlFor="vo-notes">Notes (Optional)</label>
                  <textarea
                    id="vo-notes"
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDispatchLot(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || !vendorId}
              >
                {saving ? 'Dispatching...' : 'Confirm Dispatch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Direct Vendor-to-Vendor Transfer */}
      {transferJob && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-sheet" onSubmit={handleTransferSubmit}>
            <div className="modal-header">
              <h2 className="modal-title">
                Transfer Lot {transferJob.lotNo} Directly to Next Vendor
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setTransferJob(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="alert-row">
                <span>
                  From: <strong>{transferJob.vendorName}</strong> (
                  {formatPieces(transferJob.givenPieces)} given)
                </span>
              </div>

              <div className="field">
                <label>Next Process *</label>
                <div className="segmented" style={{ width: '100%' }}>
                  {(['embroidery', 'printing', 'stitching'] as VendorProcessType[]).map(
                    (p) => (
                      <button
                        key={p}
                        type="button"
                        style={{ flex: 1 }}
                        className={`segmented-btn ${
                          processType === p ? 'active' : ''
                        }`}
                        onClick={() => handleProcessChange(p)}
                      >
                        {PROCESS_LABELS[p]}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="tr-vendor">Next Vendor / Section *</label>
                  <select
                    id="tr-vendor"
                    required
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                  >
                    <option value="">Choose next vendor...</option>
                    {procVendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="tr-pcs">Pieces Handed Over (pcs) *</label>
                  <input
                    id="tr-pcs"
                    type="number"
                    min={0}
                    required
                    value={piecesCount}
                    onChange={(e) => setPiecesCount(e.target.value)}
                  />
                  {transferMissingPreview > 0 && (
                    <span style={{ fontSize: '12px', color: 'var(--status-red)', fontWeight: 700 }}>
                      {transferMissingPreview} missing pcs will be logged on{' '}
                      {transferJob.vendorName}
                    </span>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="tr-date">Transfer Date *</label>
                  <input
                    id="tr-date"
                    type="date"
                    required
                    value={actionDate}
                    onChange={(e) => setActionDate(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="tr-exp-date">
                    Expected Return Date (Optional)
                  </label>
                  <input
                    id="tr-exp-date"
                    type="date"
                    value={expectedReturnDate}
                    onChange={(e) => setExpectedReturnDate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="tr-exp-unit">
                    Expected Return Unit (Optional)
                  </label>
                  <select
                    id="tr-exp-unit"
                    value={expectedReturnUnit}
                    onChange={(e) => setExpectedReturnUnit(e.target.value)}
                  >
                    <option value="">Not specified</option>
                    {FACTORY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setTransferJob(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || !vendorId}
              >
                {saving ? 'Transferring...' : 'Confirm Transfer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 3: Receive & Count at Unit */}
      {receiveJob && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-sheet" onSubmit={handleReceiveSubmit}>
            <div className="modal-header">
              <h2 className="modal-title">
                Receive Lot {receiveJob.lotNo} ({receiveJob.color}) into Unit
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setReceiveJob(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="calc-preview">
                <div>
                  <div className="lot-metric-label">Vendor</div>
                  <div style={{ fontWeight: 700, fontSize: '13.5px' }}>
                    {receiveJob.vendorName}
                  </div>
                </div>
                <div>
                  <div className="lot-metric-label">Pieces Given</div>
                  <div className="mono" style={{ fontWeight: 800, fontSize: '15px' }}>
                    {formatPieces(receiveJob.givenPieces)}
                  </div>
                </div>
                <div>
                  <div className="lot-metric-label">Auto Missing</div>
                  <div
                    className="mono"
                    style={{
                      fontWeight: 800,
                      fontSize: '15px',
                      color:
                        receiveMissingPreview > 0
                          ? 'var(--status-red)'
                          : 'var(--status-green)',
                    }}
                  >
                    {formatPieces(receiveMissingPreview)}
                  </div>
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="rc-pcs">Pieces Counted / Received *</label>
                  <input
                    id="rc-pcs"
                    type="number"
                    min={0}
                    required
                    value={piecesCount}
                    onChange={(e) => setPiecesCount(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="rc-date">Date Received *</label>
                  <input
                    id="rc-date"
                    type="date"
                    required
                    value={actionDate}
                    onChange={(e) => setActionDate(e.target.value)}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="rc-unit">Received Into Unit *</label>
                  <select
                    id="rc-unit"
                    value={returnedUnit}
                    onChange={(e) =>
                      setReturnedUnit(e.target.value as FactoryUnit)
                    }
                  >
                    {FACTORY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field full">
                  <label htmlFor="rc-notes">Remarks (Optional)</label>
                  <textarea
                    id="rc-notes"
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Reason for any shortage or quality note..."
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setReceiveJob(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Confirm Receipt'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
