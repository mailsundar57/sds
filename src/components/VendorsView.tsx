import React, { useMemo, useState } from 'react';
import {
  Edit3,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  formatInr,
  formatKg,
  formatPieces,
} from '../lib/format';
import { buildVendorSummaries } from '../services/analyticsService';
import type { MovementRecord, Vendor } from '../types/domain';

interface VendorsViewProps {
  vendors: Vendor[];
  movements: MovementRecord[];
  onAddVendor: () => void;
  onEditVendor: (vendor: Vendor) => void;
  onDeleteVendor: (vendor: Vendor) => void;
}

export const VendorsView: React.FC<VendorsViewProps> = ({
  vendors,
  movements,
  onAddVendor,
  onEditVendor,
  onDeleteVendor,
}) => {
  const [query, setQuery] = useState('');

  const summaries = useMemo(
    () => buildVendorSummaries(vendors, movements),
    [vendors, movements]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return summaries;
    return summaries.filter(
      ({ vendor }) =>
        vendor.name.toLowerCase().includes(q) ||
        vendor.specialty.toLowerCase().includes(q) ||
        vendor.location.toLowerCase().includes(q) ||
        vendor.contactName.toLowerCase().includes(q)
    );
  }, [summaries, query]);

  return (
    <>
      <div className="filter-bar">
        <div className="search-box">
          <Search size={16} />
          <input
            id="vendors-search"
            type="search"
            className="search-input"
            placeholder="Search knitting, dyeing, printing, stitching vendor..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          id="btn-add-vendor"
          type="button"
          className="btn btn-primary"
          onClick={onAddVendor}
        >
          <Plus size={16} /> Add Vendor
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontWeight: 700 }}>No outside vendors listed</div>
          <div style={{ fontSize: '13.5px' }}>
            Add your knitting mills, dyeing plants, printers, and job-work stitching
            units to track pending balances and rates.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onAddVendor}
          >
            <Plus size={16} /> Add First Vendor
          </button>
        </div>
      ) : (
        <div className="lot-grid">
          {filtered.map((item) => {
            const { vendor } = item;
            const hasPending = item.openChallans > 0;
            return (
              <article className="lot-card" key={vendor.id}>
                <div className="lot-head">
                  <div style={{ minWidth: 0 }}>
                    <span className="badge badge-copper">{vendor.specialty}</span>
                    <h3 className="lot-title" style={{ marginTop: '6px' }}>
                      {vendor.name}
                    </h3>
                    <div className="lot-buyer">
                      {vendor.contactName || 'Manager'}
                      {vendor.location ? ` · ${vendor.location}` : ''}
                    </div>
                  </div>
                  {item.overdueChallans > 0 ? (
                    <span className="badge badge-red">
                      {item.overdueChallans} Overdue
                    </span>
                  ) : hasPending ? (
                    <span className="badge badge-amber">
                      {item.openChallans} Open
                    </span>
                  ) : (
                    <span className="badge badge-green">Clear</span>
                  )}
                </div>

                <div className="lot-metrics">
                  <div>
                    <div className="lot-metric-label">Std Rate</div>
                    <div className="lot-metric-val tabular">
                      {formatInr(vendor.rateInr)}/{vendor.rateUnit === 'kg' ? 'kg' : 'pc'}
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Pending Outside</div>
                    <div className="lot-metric-val tabular">
                      {item.pendingKg > 0
                        ? formatKg(item.pendingKg)
                        : item.pendingPieces > 0
                        ? formatPieces(item.pendingPieces)
                        : 'None'}
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Total Spend</div>
                    <div className="lot-metric-val tabular">
                      {formatInr(item.totalSpendInr)}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '12px',
                    color: 'var(--text-secondary)',
                    gap: '8px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span>Lead time: {vendor.leadTimeDays} days</span>
                  <span className="tabular">
                    Avg Loss/Rej: {item.avgRejectionPct}% ({item.totalMoves} jobs)
                  </span>
                </div>

                {vendor.notes && (
                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                    {vendor.notes}
                  </div>
                )}

                <div className="lot-footer">
                  {vendor.phone ? (
                    <a
                      href={`tel:${vendor.phone.replace(/\s+/g, '')}`}
                      className="btn btn-secondary btn-sm"
                    >
                      <Phone size={14} /> Call
                    </a>
                  ) : (
                    <span
                      style={{
                        fontSize: '12px',
                        color: 'var(--text-muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <MapPin size={13} /> {vendor.location || 'Local'}
                    </span>
                  )}

                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Edit ${vendor.name}`}
                      onClick={() => onEditVendor(vendor)}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Delete ${vendor.name}`}
                      onClick={() => onDeleteVendor(vendor)}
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
