import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Phone, ShieldAlert } from 'lucide-react';
import {
  exportRowsToCsv,
  formatInr,
  formatPieces,
  formatShortDate,
  todayIsoDate,
} from '../lib/format';
import { buildVendorDebitSummaries } from '../services/sdsAnalytics';
import type { Vendor, VendorJob, VendorType } from '../types/domain';

interface VendorLedgerViewProps {
  vendors: Vendor[];
  vendorJobs: VendorJob[];
  saving: boolean;
  onSettleDebits: (jobIds: string[], settledDate: string) => Promise<void>;
}

const VENDOR_TYPE_LABEL: Record<VendorType, string> = {
  fabric_supplier: 'Fabric Supplier',
  stitching_section: 'Stitching Section',
  embroidery: 'Embroidery Vendor',
  printing: 'Printing Vendor',
};

export const VendorLedgerView: React.FC<VendorLedgerViewProps> = ({
  vendors,
  vendorJobs,
  saving,
  onSettleDebits,
}) => {
  const [typeFilter, setTypeFilter] = useState<
    'all' | 'stitching_section' | 'embroidery' | 'printing'
  >('all');
  const [selectedVendorId, setSelectedVendorId] = useState<string>('all');
  const [debitFilter, setDebitFilter] = useState<'pending' | 'settled' | 'all'>(
    'pending'
  );

  const summaries = useMemo(
    () => buildVendorDebitSummaries(vendors, vendorJobs),
    [vendors, vendorJobs]
  );

  const filteredSummaries = useMemo(() => {
    return summaries.filter((s) => {
      if (typeFilter !== 'all' && s.vendor.vendorType !== typeFilter) {
        return false;
      }
      return true;
    });
  }, [summaries, typeFilter]);

  const activeSummary = useMemo(() => {
    if (selectedVendorId === 'all') return null;
    return (
      filteredSummaries.find((s) => s.vendor.id === selectedVendorId) || null
    );
  }, [filteredSummaries, selectedVendorId]);

  const tableJobs = useMemo(() => {
    const allowedVendorIds = new Set(
      filteredSummaries.map((s) => s.vendor.id)
    );
    return vendorJobs
      .filter((j) => {
        if (j.missingPieces <= 0) return false;
        if (
          selectedVendorId !== 'all' &&
          j.vendorId !== selectedVendorId
        ) {
          return false;
        }
        if (
          selectedVendorId === 'all' &&
          !allowedVendorIds.has(j.vendorId)
        ) {
          return false;
        }
        if (debitFilter !== 'all' && j.debitStatus !== debitFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        (b.dateReceived || b.dateGiven).localeCompare(
          a.dateReceived || a.dateGiven
        )
      );
  }, [vendorJobs, filteredSummaries, selectedVendorId, debitFilter]);

  const pendingVisibleIds = useMemo(
    () =>
      tableJobs.filter((j) => j.debitStatus === 'pending').map((j) => j.id),
    [tableJobs]
  );

  const totals = useMemo(() => {
    const pendingMissing = tableJobs
      .filter((j) => j.debitStatus === 'pending')
      .reduce((s, j) => s + j.missingPieces, 0);
    const pendingInr = tableJobs
      .filter((j) => j.debitStatus === 'pending')
      .reduce((s, j) => s + (j.debitAmountInr || 0), 0);
    const settledMissing = tableJobs
      .filter((j) => j.debitStatus === 'settled')
      .reduce((s, j) => s + j.missingPieces, 0);
    const settledInr = tableJobs
      .filter((j) => j.debitStatus === 'settled')
      .reduce((s, j) => s + (j.debitAmountInr || 0), 0);
    return { pendingMissing, pendingInr, settledMissing, settledInr };
  }, [tableJobs]);

  const handleSettleAllVisible = async () => {
    if (pendingVisibleIds.length === 0) return;
    if (
      !window.confirm(
        `Mark ${pendingVisibleIds.length} shortage entr${
          pendingVisibleIds.length === 1 ? 'y' : 'ies'
        } (${totals.pendingMissing} missing pcs / ${formatInr(
          totals.pendingInr
        )}) as Debited / Settled?`
      )
    ) {
      return;
    }
    await onSettleDebits(pendingVisibleIds, todayIsoDate());
  };

  const handleExport = () => {
    exportRowsToCsv(
      `sds-garments-vendor-missing-ledger-${todayIsoDate()}.csv`,
      [
        'Vendor',
        'Process',
        'Lot No',
        'Catalog Range',
        'Color',
        'Date Given',
        'Date Received',
        'Given Pcs',
        'Received Pcs',
        'Missing Pcs',
        'Debit Amount (INR)',
        'Debit Status',
        'Settled Date',
      ],
      tableJobs.map((j) => [
        j.vendorName,
        j.processType,
        j.lotNo,
        j.catalogRange,
        j.color,
        j.dateGiven,
        j.dateReceived,
        j.givenPieces,
        j.receivedPieces,
        j.missingPieces,
        j.debitAmountInr,
        j.debitStatus,
        j.debitSettledDate,
      ])
    );
  };

  return (
    <>
      {/* Filter Controls: Vendor Type + Vendor Dropdown */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', flex: 1 }}>
            <div className="field" style={{ minWidth: '180px' }}>
              <label htmlFor="vl-type">Vendor Type</label>
              <select
                id="vl-type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(
                    e.target.value as
                      | 'all'
                      | 'stitching_section'
                      | 'embroidery'
                      | 'printing'
                  );
                  setSelectedVendorId('all');
                }}
              >
                <option value="all">All Vendor Types</option>
                <option value="stitching_section">Stitching Sections</option>
                <option value="embroidery">Embroidery Vendors</option>
                <option value="printing">Printing Vendors</option>
              </select>
            </div>

            <div className="field" style={{ minWidth: '240px', flex: 1 }}>
              <label htmlFor="vl-vendor">Select Vendor / Section</label>
              <select
                id="vl-vendor"
                value={selectedVendorId}
                onChange={(e) => setSelectedVendorId(e.target.value)}
              >
                <option value="all">All Vendors (Combined Ledger)</option>
                {filteredSummaries.map((s) => (
                  <option key={s.vendor.id} value={s.vendor.id}>
                    {s.vendor.name} — {s.pendingMissingPieces} pending missing
                    pcs
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {activeSummary?.vendor.phone && (
              <a
                href={`tel:${activeSummary.vendor.phone.replace(/\s+/g, '')}`}
                className="btn btn-secondary"
              >
                <Phone size={15} /> Call Vendor
              </a>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExport}
              disabled={tableJobs.length === 0}
            >
              <Download size={15} /> CSV
            </button>
            {pendingVisibleIds.length > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={handleSettleAllVisible}
              >
                <CheckCircle2 size={15} /> Mark Settled ({pendingVisibleIds.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Summary KPIs */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Pending Missing Pieces</span>
            <ShieldAlert size={15} color="var(--status-red)" />
          </div>
          <div
            className="kpi-value tabular"
            style={{
              color:
                totals.pendingMissing > 0
                  ? 'var(--status-red)'
                  : 'var(--status-green)',
            }}
          >
            {formatPieces(totals.pendingMissing)}
          </div>
          <div className="kpi-meta">Unsettled vendor shortages</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Pending Debit Value</div>
          <div className="kpi-value tabular">
            {formatInr(totals.pendingInr)}
          </div>
          <div className="kpi-meta">Ready to deduct at settlement</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Already Debited / Settled</div>
          <div className="kpi-value tabular">
            {formatPieces(totals.settledMissing)}
          </div>
          <div className="kpi-meta">{formatInr(totals.settledInr)} settled</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Vendors Tracked</div>
          <div className="kpi-value tabular">{filteredSummaries.length}</div>
          <div className="kpi-meta">Sections · Embroidery · Printing</div>
        </div>
      </section>

      {/* Rolling Missing-Piece Table */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Rolling Missing-Piece Debit Ledger
              {activeSummary ? ` — ${activeSummary.vendor.name}` : ''}
            </h2>
            <p className="card-subtitle">
              Exact lot number, color, date given, date received, and shortage
              per vendor
            </p>
          </div>
          <div className="segmented">
            {(
              [
                ['pending', 'Pending Debit'],
                ['settled', 'Settled'],
                ['all', 'All History'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`segmented-btn ${debitFilter === val ? 'active' : ''}`}
                onClick={() => setDebitFilter(val)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {tableJobs.length === 0 ? (
          <div className="empty-state">
            <CheckCircle2 size={28} color="var(--status-green)" />
            <div style={{ fontWeight: 700 }}>No missing-piece shortages here</div>
            <div style={{ fontSize: '13px' }}>
              All vendor accounts in this view are clear.
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vendor / Process</th>
                  <th>Lot &amp; Color</th>
                  <th>Date Given</th>
                  <th>Date Received</th>
                  <th>Given</th>
                  <th>Received</th>
                  <th>Missing</th>
                  <th>Debit (₹)</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {tableJobs.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{j.vendorName}</div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        {j.processType.toUpperCase()}
                      </div>
                    </td>
                    <td>
                      <strong className="mono">Lot {j.lotNo}</strong> · {j.color}
                      <div className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        Cat {j.catalogRange}
                      </div>
                    </td>
                    <td className="mono">{formatShortDate(j.dateGiven)}</td>
                    <td className="mono">{formatShortDate(j.dateReceived)}</td>
                    <td className="mono">{j.givenPieces}</td>
                    <td className="mono">{j.receivedPieces}</td>
                    <td>
                      <span className="badge badge-red mono">
                        {j.missingPieces} pcs
                      </span>
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {formatInr(j.debitAmountInr)}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          j.debitStatus === 'settled'
                            ? 'badge-green'
                            : 'badge-amber'
                        }`}
                      >
                        {j.debitStatus === 'settled'
                          ? `Settled ${formatShortDate(j.debitSettledDate)}`
                          : 'Pending Debit'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {j.debitStatus === 'pending' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={saving}
                          onClick={() => onSettleDebits([j.id], todayIsoDate())}
                        >
                          Mark Debited
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Per-Vendor Scorecard Grid */}
      <section className="lot-grid">
        {filteredSummaries.map((s) => (
          <article className="lot-card" key={s.vendor.id}>
            <div className="lot-head">
              <div>
                <span className="badge badge-neutral">
                  {VENDOR_TYPE_LABEL[s.vendor.vendorType]}
                </span>
                <h3 className="lot-title" style={{ marginTop: '6px' }}>
                  {s.vendor.name}
                </h3>
                <div className="lot-buyer">
                  {s.vendor.contactName || 'Manager'} · {s.vendor.location || 'Local'}
                </div>
              </div>
              {s.pendingMissingPieces > 0 ? (
                <span className="badge badge-red mono">
                  {s.pendingMissingPieces} missing
                </span>
              ) : (
                <span className="badge badge-green">Clear</span>
              )}
            </div>
            <div className="lot-metrics">
              <div>
                <div className="lot-metric-label">Outside Now</div>
                <div className="lot-metric-val tabular">
                  {formatPieces(s.piecesCurrentlyOutside)}
                </div>
              </div>
              <div>
                <div className="lot-metric-label">Pending Debit</div>
                <div className="lot-metric-val tabular">
                  {formatInr(s.pendingDebitInr)}
                </div>
              </div>
              <div>
                <div className="lot-metric-label">Total Jobs</div>
                <div className="lot-metric-val tabular">{s.totalJobsCount}</div>
              </div>
            </div>
            <div className="lot-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedVendorId(s.vendor.id)}
              >
                Inspect Ledger
              </button>
              {s.vendor.phone && (
                <a
                  href={`tel:${s.vendor.phone.replace(/\s+/g, '')}`}
                  className="btn btn-ghost btn-sm"
                >
                  <Phone size={14} /> Call
                </a>
              )}
            </div>
          </article>
        ))}
      </section>
    </>
  );
};
