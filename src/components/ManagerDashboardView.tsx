import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Boxes,
  PackageCheck,
  Scissors,
  ShieldAlert,
} from 'lucide-react';
import {
  formatInr,
  formatKg,
  formatPieces,
} from '../lib/format';
import {
  buildSdsStageWip,
  buildSdsTrendSeries,
  computeSdsDashboardKpis,
} from '../services/sdsAnalytics';
import { LotJourneyDiagram } from './LotJourneyDiagram';
import type {
  AppTab,
  FabricRoll,
  ProductionLot,
  TrendGranularity,
  VendorJob,
} from '../types/domain';

interface ManagerDashboardViewProps {
  fabricRolls: FabricRoll[];
  lots: ProductionLot[];
  vendorJobs: VendorJob[];
  onNavigate: (tab: AppTab) => void;
}

const GRANULARITY_LABELS: Record<TrendGranularity, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

export const ManagerDashboardView: React.FC<ManagerDashboardViewProps> = ({
  fabricRolls,
  lots,
  vendorJobs,
  onNavigate,
}) => {
  const [granularity, setGranularity] = useState<TrendGranularity>('weekly');
  const [lotSearch, setLotSearch] = useState('');
  const [selectedLotId, setSelectedLotId] = useState<string>('');

  const trendBuckets = useMemo(
    () => buildSdsTrendSeries(lots, granularity),
    [lots, granularity]
  );

  const kpis = useMemo(
    () => computeSdsDashboardKpis(fabricRolls, lots, vendorJobs, trendBuckets),
    [fabricRolls, lots, vendorJobs, trendBuckets]
  );

  const stageWip = useMemo(() => buildSdsStageWip(lots), [lots]);
  const maxStagePieces = useMemo(
    () => Math.max(1, ...stageWip.map((s) => s.pieces)),
    [stageWip]
  );

  const searchableLots = useMemo(() => {
    const q = lotSearch.trim().toLowerCase();
    if (!q) return lots;
    return lots.filter(
      (l) =>
        l.lotNo.toLowerCase().includes(q) ||
        l.catalogRange.toLowerCase().includes(q) ||
        l.color.toLowerCase().includes(q) ||
        l.styleName.toLowerCase().includes(q)
    );
  }, [lots, lotSearch]);

  const selectedLot = useMemo(() => {
    if (searchableLots.length === 0) return null;
    const found = searchableLots.find((l) => l.id === selectedLotId);
    if (found) return found;
    return (
      searchableLots.find((l) => l.currentStage !== 'dispatched') ||
      searchableLots[0]
    );
  }, [searchableLots, selectedLotId]);

  const nonEmptyBuckets = useMemo(
    () =>
      [...trendBuckets]
        .filter(
          (b) =>
            b.cutPieces > 0 ||
            b.dispatchablePieces > 0 ||
            b.adasPieces > 0 ||
            b.loosePieces > 0 ||
            b.missingPieces > 0
        )
        .reverse(),
    [trendBuckets]
  );

  return (
    <>
      {/* Period Selector */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: '15.5px' }}>
            SDS garments — Manager Operations Command
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            Fabric Godown ({formatKg(kpis.godownRemainingKg)}) ·{' '}
            {kpis.activeLotsCount} active lots ({kpis.lotsAtVendorsCount} at
            outside vendors)
          </div>
        </div>

        <div
          className="segmented"
          role="tablist"
          style={{ overflowX: 'auto', maxWidth: '100%' }}
        >
          {(
            ['daily', 'weekly', 'monthly', 'quarterly', 'yearly'] as TrendGranularity[]
          ).map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={granularity === g}
              className={`segmented-btn ${granularity === g ? 'active' : ''}`}
              onClick={() => setGranularity(g)}
            >
              {GRANULARITY_LABELS[g]}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Dispatchable ({GRANULARITY_LABELS[granularity]})</span>
            <PackageCheck size={15} />
          </div>
          <div className="kpi-value tabular">
            {formatPieces(kpis.periodDispatchable)}
          </div>
          <div className="kpi-meta tabular">
            {kpis.periodBoxes.toLocaleString('en-IN')} full boxes · Cut{' '}
            {formatPieces(kpis.periodCut)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Adas Pieces (QC Reject)</span>
            <ShieldAlert size={15} color="var(--status-red)" />
          </div>
          <div
            className="kpi-value tabular"
            style={{
              color:
                kpis.periodAdas > 0 ? 'var(--status-red)' : 'var(--text-primary)',
            }}
          >
            {formatPieces(kpis.periodAdas)}
          </div>
          <div className="kpi-meta tabular">
            {kpis.adasRatePct}% Adas rate · {formatPieces(kpis.totalAdasStock)}{' '}
            cumulative
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Loose Pieces</span>
            <Scissors size={15} color="var(--status-amber)" />
          </div>
          <div
            className="kpi-value tabular"
            style={{
              color:
                kpis.periodLoose > 0
                  ? 'var(--status-amber)'
                  : 'var(--text-primary)',
            }}
          >
            {formatPieces(kpis.periodLoose)}
          </div>
          <div className="kpi-meta tabular">
            Box leftovers · {formatPieces(kpis.totalLooseStock)} total loose
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Vendor Missing (Debit)</span>
            <Boxes size={15} color="var(--accent-copper)" />
          </div>
          <div
            className="kpi-value tabular"
            style={{
              color:
                kpis.pendingVendorMissing > 0
                  ? 'var(--status-red)'
                  : 'var(--status-green)',
            }}
          >
            {formatPieces(kpis.pendingVendorMissing)}
          </div>
          <div className="kpi-meta tabular">
            Pending debit: {formatInr(kpis.pendingVendorDebitInr)}
          </div>
        </div>
      </section>

      {/* Golden Tally Flow Strip */}
      <section className="card">
        <div className="card-header" style={{ marginBottom: '12px' }}>
          <div>
            <h2 className="card-title">
              Golden Tally ({GRANULARITY_LABELS[granularity]}): Cut = Packed +
              Loose + Adas + Missing
            </h2>
            <p className="card-subtitle">
              Complete piece accountability from Cutting to Customer Dispatch
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('vendor_ledger')}
          >
            Vendor Debit Ledger <ArrowUpRight size={14} />
          </button>
        </div>

        <div className="flow-strip">
          <div className="flow-step">
            <span className="flow-step-label">Cut Pieces</span>
            <strong className="flow-step-val tabular">
              {formatPieces(kpis.periodCut)}
            </strong>
            <span className="flow-step-sub">Started after cutting</span>
          </div>
          <div className="flow-step flow-step-dispatch">
            <span className="flow-step-label">Packed / Dispatchable</span>
            <strong className="flow-step-val tabular">
              {formatPieces(kpis.periodDispatchable)}
            </strong>
            <span className="flow-step-sub">
              {kpis.periodBoxes} full catalog boxes
            </span>
          </div>
          <div className="flow-step flow-step-loose">
            <span className="flow-step-label">Loose Pieces</span>
            <strong className="flow-step-val tabular">
              {formatPieces(kpis.periodLoose)}
            </strong>
            <span className="flow-step-sub">Remainder &lt; box size</span>
          </div>
          <div className="flow-step flow-step-adas">
            <span className="flow-step-label">Adas Pieces (QC)</span>
            <strong className="flow-step-val tabular">
              {formatPieces(kpis.periodAdas)}
            </strong>
            <span className="flow-step-sub">{kpis.adasRatePct}% QC reject</span>
          </div>
          <div className="flow-step flow-step-adas">
            <span className="flow-step-label">Missing (Vendors)</span>
            <strong className="flow-step-val tabular">
              {formatPieces(kpis.periodMissing)}
            </strong>
            <span className="flow-step-sub">Debited to vendors</span>
          </div>
        </div>
      </section>

      {/* Adas, Loose & Missing Trend Chart */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Adas, Loose &amp; Vendor Missing Trend ({GRANULARITY_LABELS[granularity]})
            </h2>
            <p className="card-subtitle">
              Track QC rejects (Adas), box remainders (Loose), and vendor
              shortages (Missing) across every period
            </p>
          </div>
        </div>

        <div className="chart-box">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={trendBuckets}
              margin={{ top: 8, right: 10, left: -10, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#e7e2d8"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11.5, fill: '#535d6e' }}
                axisLine={{ stroke: '#e4dfd5' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11.5, fill: '#535d6e' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: '#14213d',
                  border: 'none',
                  borderRadius: '10px',
                  color: '#fff',
                  fontSize: '12.5px',
                }}
                formatter={(value: number, name: string) => [
                  formatPieces(value),
                  name,
                ]}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="adasPieces" name="Adas (QC)" fill="#b92b27" radius={[4, 4, 0, 0]} />
              <Bar dataKey="loosePieces" name="Loose" fill="#d48806" radius={[4, 4, 0, 0]} />
              <Bar dataKey="missingPieces" name="Missing (Vendor)" fill="#14213d" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Track Lot / Catalog in Pipeline (Dynamic Flow Diagram) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Track Lot in Pipeline</h2>
            <p className="card-subtitle">
              Search by Lot No. (e.g. 1001) or Catalog Range (1001-1008) to see
              its exact custom route &amp; live location
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="search"
              className="search-input"
              style={{ width: '170px', paddingLeft: '12px', minHeight: '38px' }}
              placeholder="Search 1001..."
              value={lotSearch}
              onChange={(e) => setLotSearch(e.target.value)}
            />
            {searchableLots.length > 0 && (
              <select
                value={selectedLot?.id || ''}
                onChange={(e) => setSelectedLotId(e.target.value)}
                style={{
                  minHeight: '38px',
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-surface)',
                  fontWeight: 700,
                }}
              >
                {searchableLots.map((l) => (
                  <option key={l.id} value={l.id}>
                    Lot {l.lotNo} — {l.color} ({l.currentLocation})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {searchableLots.length > 1 && (
          <div className="chip-row" style={{ marginBottom: '12px' }}>
            {searchableLots.slice(0, 10).map((l) => (
              <button
                key={l.id}
                type="button"
                className={`chip mono ${selectedLot?.id === l.id ? 'active' : ''}`}
                onClick={() => setSelectedLotId(l.id)}
              >
                {l.lotNo} · {l.color}
              </button>
            ))}
          </div>
        )}

        {selectedLot ? (
          <LotJourneyDiagram lot={selectedLot} vendorJobs={vendorJobs} />
        ) : (
          <div className="empty-state">
            <span>No lots match your search.</span>
          </div>
        )}
      </section>

      {/* Live Stage Pipeline (WIP) — Kept in exact current format! + Period Breakdown */}
      <section className="equal-two-col">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Live Stage Pipeline (WIP)</h2>
              <p className="card-subtitle">
                Indigo = In-House · Copper = Outside Vendor (always tracked in
                pcs after Cutting)
              </p>
            </div>
          </div>

          <div className="pipeline-list">
            {stageWip.map((st) => {
              const widthPct =
                st.pieces > 0
                  ? Math.max(8, Math.round((st.pieces / maxStagePieces) * 100))
                  : 0;
              return (
                <div className="pipeline-row" key={st.stage}>
                  <div className="pipeline-stage" title={st.label}>
                    <span className="badge badge-neutral mono">{st.code}</span>
                    <span>{st.label}</span>
                  </div>
                  <div className="pipeline-track">
                    <div
                      className={`pipeline-fill ${st.isVendor ? 'vendor' : ''}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div className="pipeline-stat tabular">
                    {st.lotCount > 0
                      ? `${st.lotCount} lot${st.lotCount > 1 ? 's' : ''} · ${formatPieces(
                          st.pieces
                        )}`
                      : 'Clear'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {GRANULARITY_LABELS[granularity]} Adas, Loose &amp; Missing Table
              </h2>
              <p className="card-subtitle">Exact piece reconciliation per period</p>
            </div>
          </div>

          {nonEmptyBuckets.length === 0 ? (
            <div className="empty-state">
              <span>No production records in this window yet.</span>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Cut</th>
                    <th>Packed</th>
                    <th>Adas</th>
                    <th>Loose</th>
                    <th>Missing</th>
                  </tr>
                </thead>
                <tbody>
                  {nonEmptyBuckets.map((b) => (
                    <tr key={b.key}>
                      <td style={{ fontWeight: 700 }}>{b.label}</td>
                      <td className="mono">{b.cutPieces.toLocaleString('en-IN')}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {b.dispatchablePieces.toLocaleString('en-IN')}
                      </td>
                      <td>
                        <span className="badge badge-red mono">{b.adasPieces}</span>
                      </td>
                      <td>
                        <span className="badge badge-amber mono">{b.loosePieces}</span>
                      </td>
                      <td>
                        <span className="badge badge-neutral mono">
                          {b.missingPieces}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </>
  );
};
