import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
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
  AlertTriangle,
  ArrowUpRight,
  Layers,
  PackageCheck,
  Scissors,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  formatCompactInr,
  formatInr,
  formatKg,
  formatPieces,
  formatShortDate,
} from '../lib/format';
import {
  buildStageWip,
  buildTrendSeries,
  computeDashboardKpis,
} from '../services/analyticsService';
import { LotPipelineDiagram } from './LotPipelineDiagram';
import type {
  AppTab,
  MaterialItem,
  MovementRecord,
  ProductionLot,
  TrendGranularity,
  WorkflowStage,
} from '../types/domain';

interface DashboardViewProps {
  stages: WorkflowStage[];
  lots: ProductionLot[];
  movements: MovementRecord[];
  materials: MaterialItem[];
  onNavigate: (tab: AppTab) => void;
  onQuickLogMove: (lot?: ProductionLot) => void;
  onQuickNewLot: () => void;
}

const GRANULARITY_LABELS: Record<TrendGranularity, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

const GRANULARITY_SUBTITLES: Record<TrendGranularity, string> = {
  daily: 'Last 14 days',
  weekly: 'Last 12 weeks',
  monthly: 'Last 12 months',
  quarterly: 'Last 8 quarters',
  yearly: 'Multi-year comparison',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  stages,
  lots,
  movements,
  materials,
  onNavigate,
  onQuickLogMove,
  onQuickNewLot,
}) => {
  const [granularity, setGranularity] = useState<TrendGranularity>('weekly');
  const [chartMetric, setChartMetric] = useState<'pieces' | 'kg' | 'costInr'>(
    'pieces'
  );
  const [selectedLotId, setSelectedLotId] = useState<string>('');

  const selectedLot = useMemo(() => {
    if (lots.length === 0) return null;
    const found = lots.find((l) => l.id === selectedLotId);
    if (found) return found;
    return (
      lots.find((l) => l.status !== 'dispatched') || lots[0]
    );
  }, [lots, selectedLotId]);

  const trendBuckets = useMemo(
    () => buildTrendSeries(movements, granularity),
    [movements, granularity]
  );

  const kpis = useMemo(
    () => computeDashboardKpis(lots, movements, materials, trendBuckets),
    [lots, movements, materials, trendBuckets]
  );

  const stageWip = useMemo(() => buildStageWip(stages, lots), [stages, lots]);
  const maxStagePieces = useMemo(
    () => Math.max(1, ...stageWip.map((s) => s.targetPieces)),
    [stageWip]
  );

  const nonEmptyBuckets = useMemo(
    () =>
      [...trendBuckets]
        .filter(
          (b) =>
            b.cutPieces > 0 ||
            b.pieces > 0 ||
            b.adasPieces > 0 ||
            b.loosePieces > 0
        )
        .reverse(),
    [trendBuckets]
  );

  const readyPiecesTotal = kpis.periodPieces + kpis.periodLoosePieces;

  return (
    <>
      {/* Period Selector Bar */}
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
          <div style={{ fontWeight: 700, fontSize: '15px' }}>
            SDS garments Production, Adas &amp; Loose Tracker
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            {GRANULARITY_SUBTITLES[granularity]} · {kpis.yarnStartCount} yarn-start &amp;{' '}
            {kpis.fabricStartCount} fabric-start lots
          </div>
        </div>

        <div
          className="segmented"
          role="tablist"
          aria-label="Trend time period"
          style={{ overflowX: 'auto', maxWidth: '100%' }}
        >
          {(
            ['daily', 'weekly', 'monthly', 'quarterly', 'yearly'] as TrendGranularity[]
          ).map((g) => (
            <button
              key={g}
              id={`trend-tab-${g}`}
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

      {/* Primary KPI Strip */}
      <section className="kpi-grid" aria-label="Key factory metrics">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Dispatchable ({GRANULARITY_LABELS[granularity]})</span>
            <PackageCheck size={15} />
          </div>
          <div className="kpi-value tabular">
            {formatPieces(kpis.periodPieces)}
          </div>
          <div className="kpi-meta tabular">
            {kpis.periodBundles.toLocaleString('en-IN')} bundles (×10) · Cut{' '}
            {formatPieces(kpis.periodCutPieces)}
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
                kpis.periodAdasPieces > 0
                  ? 'var(--status-red)'
                  : 'var(--text-primary)',
            }}
          >
            {formatPieces(kpis.periodAdasPieces)}
          </div>
          <div className="kpi-meta tabular">
            {kpis.adasRatePct}% Adas rate · {formatPieces(kpis.cumulativeAdasStock)} on
            active lots
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Loose Pieces (&lt; 10 Bundle)</span>
            <Scissors size={15} color="var(--status-amber)" />
          </div>
          <div
            className="kpi-value tabular"
            style={{
              color:
                kpis.periodLoosePieces > 0
                  ? 'var(--status-amber)'
                  : 'var(--text-primary)',
            }}
          >
            {formatPieces(kpis.periodLoosePieces)}
          </div>
          <div className="kpi-meta tabular">
            Leftover from packing · {formatPieces(kpis.cumulativeLooseStock)} total
            loose stock
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Spend &amp; Active WIP</span>
            <TrendingUp size={15} />
          </div>
          <div className="kpi-value tabular">
            {formatCompactInr(kpis.periodCostInr)}
          </div>
          <div className="kpi-meta tabular">
            {kpis.activeLotsCount} WIP lots ({kpis.lotsAtVendorsCount} at vendors) ·{' '}
            {formatKg(kpis.periodKg)}
          </div>
        </div>
      </section>

      {/* Cutting -> Adas -> Ready -> Dispatchable Bundles + Loose Flow Strip */}
      <section className="card">
        <div className="card-header" style={{ marginBottom: '12px' }}>
          <div>
            <h2 className="card-title">
              Cut → QC Adas → 10-Piece Bundle Dispatch Flow ({GRANULARITY_LABELS[granularity]})
            </h2>
            <p className="card-subtitle">
              Automatic split of ready garments into full 10-piece dispatch bundles
              and remaining loose pieces
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onQuickLogMove()}
          >
            + Log Cut / QC / Dispatch
          </button>
        </div>

        <div className="flow-strip">
          <div className="flow-step">
            <span className="flow-step-label">1. Cut Pieces</span>
            <strong className="flow-step-val tabular">
              {formatPieces(kpis.periodCutPieces)}
            </strong>
            <span className="flow-step-sub">After cutting stage</span>
          </div>
          <div className="flow-step flow-step-adas">
            <span className="flow-step-label">2. Adas Pieces</span>
            <strong className="flow-step-val tabular">
              − {formatPieces(kpis.periodAdasPieces)}
            </strong>
            <span className="flow-step-sub">QC rejected ({kpis.adasRatePct}%)</span>
          </div>
          <div className="flow-step">
            <span className="flow-step-label">3. Ready to Pack</span>
            <strong className="flow-step-val tabular">
              {formatPieces(readyPiecesTotal)}
            </strong>
            <span className="flow-step-sub">QC passed garments</span>
          </div>
          <div className="flow-step flow-step-dispatch">
            <span className="flow-step-label">4. Dispatchable Bundles</span>
            <strong className="flow-step-val tabular">
              {formatPieces(kpis.periodPieces)}
            </strong>
            <span className="flow-step-sub">
              {kpis.periodBundles.toLocaleString('en-IN')} bundles × 10 pcs
            </span>
          </div>
          <div className="flow-step flow-step-loose">
            <span className="flow-step-label">5. Loose Pieces</span>
            <strong className="flow-step-val tabular">
              {formatPieces(kpis.periodLoosePieces)}
            </strong>
            <span className="flow-step-sub">Remainder &lt; 10 pcs</span>
          </div>
        </div>
      </section>

      {/* Primary Charts: Adas & Loose Trend + Production & Cost Trend */}
      <section className="equal-two-col">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                Adas &amp; Loose Pieces Trend ({GRANULARITY_LABELS[granularity]})
              </h2>
              <p className="card-subtitle">
                Track QC rejects (Adas) vs. packing leftovers (Loose) over time
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('movements')}
            >
              Full Log <ArrowUpRight size={14} />
            </button>
          </div>

          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={trendBuckets}
                margin={{ top: 8, right: 8, left: -12, bottom: 4 }}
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
                <Bar
                  dataKey="adasPieces"
                  name="Adas Pieces"
                  fill="#b92b27"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="loosePieces"
                  name="Loose Pieces"
                  fill="#d48806"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {GRANULARITY_LABELS[granularity]} Output, Weight &amp; Spend
              </h2>
              <p className="card-subtitle">
                Switch between Dispatchable Pieces, Fabric/Yarn kg, and INR
              </p>
            </div>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${chartMetric === 'pieces' ? 'active' : ''}`}
                onClick={() => setChartMetric('pieces')}
              >
                Dispatch
              </button>
              <button
                type="button"
                className={`segmented-btn ${chartMetric === 'kg' ? 'active' : ''}`}
                onClick={() => setChartMetric('kg')}
              >
                Weight (kg)
              </button>
              <button
                type="button"
                className={`segmented-btn ${chartMetric === 'costInr' ? 'active' : ''}`}
                onClick={() => setChartMetric('costInr')}
              >
                Spend (₹)
              </button>
            </div>
          </div>

          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trendBuckets}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="sdsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14213d" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#14213d" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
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
                  tick={{ fontSize: 11.5, fill: '#535d6e' }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  tickFormatter={(v: number) =>
                    chartMetric === 'costInr'
                      ? formatCompactInr(v)
                      : v >= 1000
                      ? `${(v / 1000).toFixed(1)}k`
                      : String(v)
                  }
                />
                <Tooltip
                  contentStyle={{
                    background: '#14213d',
                    border: 'none',
                    borderRadius: '10px',
                    color: '#fff',
                    fontSize: '12.5px',
                  }}
                  formatter={(value: number) => {
                    if (chartMetric === 'pieces')
                      return [formatPieces(value), 'Dispatchable'];
                    if (chartMetric === 'kg') return [formatKg(value), 'Weight'];
                    return [formatInr(value), 'Spend'];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={chartMetric}
                  stroke="#14213d"
                  strokeWidth={2.5}
                  fill="url(#sdsFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Period-by-Period Adas & Loose Breakdown Table */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              {GRANULARITY_LABELS[granularity]} Adas &amp; Loose Breakdown
            </h2>
            <p className="card-subtitle">
              Exact numbers per {granularity.replace('ly', '')} for Cut, Dispatchable
              bundles, Adas, and Loose pieces
            </p>
          </div>
        </div>

        {nonEmptyBuckets.length === 0 ? (
          <div className="empty-state">
            <span>
              No piece movements logged in this {granularity.replace('ly', '')} window
              yet.
            </span>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Cut Pcs</th>
                  <th>Dispatchable (Bundles)</th>
                  <th>Adas Pcs</th>
                  <th>Loose Pcs</th>
                  <th>Adas %</th>
                </tr>
              </thead>
              <tbody>
                {nonEmptyBuckets.map((b) => {
                  const base =
                    b.cutPieces > 0
                      ? b.cutPieces
                      : b.pieces + b.adasPieces + b.loosePieces;
                  const adasPct =
                    base > 0 ? ((b.adasPieces / base) * 100).toFixed(2) : '0.00';
                  const bundles = Math.floor(b.pieces / 10);
                  return (
                    <tr key={b.key}>
                      <td style={{ fontWeight: 700 }}>{b.label}</td>
                      <td className="mono">{formatPieces(b.cutPieces)}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {formatPieces(b.pieces)}{' '}
                        <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                          ({bundles} bdl)
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            b.adasPieces > 0 ? 'badge-red' : 'badge-neutral'
                          } mono`}
                        >
                          {formatPieces(b.adasPieces)}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            b.loosePieces > 0 ? 'badge-amber' : 'badge-neutral'
                          } mono`}
                        >
                          {formatPieces(b.loosePieces)}
                        </span>
                      </td>
                      <td className="mono">{adasPct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Lot-Specific Pipeline Flow Diagram */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Track Lot in Pipeline</h2>
            <p className="card-subtitle">
              Select a lot number to see its exact position from start to dispatch
              (kg before Cutting → pieces from Cutting onward)
            </p>
          </div>
          {lots.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label
                htmlFor="dashboard-lot-picker"
                style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-secondary)' }}
              >
                Lot No:
              </label>
              <select
                id="dashboard-lot-picker"
                value={selectedLot?.id || ''}
                onChange={(e) => setSelectedLotId(e.target.value)}
                style={{
                  minHeight: '38px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-surface)',
                  fontWeight: 700,
                  fontSize: '13.5px',
                }}
              >
                {lots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lotCode} — {l.styleName} ({l.currentStageName})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {lots.length > 1 && (
          <div className="chip-row" style={{ marginBottom: '12px' }}>
            {lots.slice(0, 8).map((l) => (
              <button
                key={l.id}
                type="button"
                className={`chip mono ${selectedLot?.id === l.id ? 'active' : ''}`}
                onClick={() => setSelectedLotId(l.id)}
              >
                {l.lotCode} · {l.currentStageName}
              </button>
            ))}
          </div>
        )}

        {selectedLot ? (
          <LotPipelineDiagram
            lot={selectedLot}
            stages={stages}
            movements={movements}
            onLogMoveForLot={onQuickLogMove}
          />
        ) : (
          <div className="empty-state">
            <span>Create a production lot to visualize its live pipeline flow.</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onQuickNewLot}
            >
              + New Lot
            </button>
          </div>
        )}
      </section>

      {/* Floor Pipeline & Action Alerts */}
      <section className="equal-two-col">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Live Stage Pipeline (WIP)</h2>
              <p className="card-subtitle">
                Indigo = In-House · Copper = Outside Vendor stage
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('workflow')}
            >
              Configure Stages
            </button>
          </div>

          {stageWip.length === 0 ? (
            <div className="empty-state">
              <Layers size={28} />
              <span>No active stages configured yet.</span>
            </div>
          ) : (
            <div className="pipeline-list">
              {stageWip.map((st) => {
                const widthPct =
                  st.targetPieces > 0
                    ? Math.max(8, Math.round((st.targetPieces / maxStagePieces) * 100))
                    : 0;
                return (
                  <div className="pipeline-row" key={st.stageCode + st.stageName}>
                    <div className="pipeline-stage" title={st.stageName}>
                      <span className="badge badge-neutral mono">
                        {st.stageCode}
                      </span>
                      <span>{st.stageName}</span>
                    </div>
                    <div className="pipeline-track">
                      <div
                        className={`pipeline-fill ${
                          st.locationType === 'vendor' ? 'vendor' : ''
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="pipeline-stat tabular">
                      {st.lotCount > 0
                        ? `${st.lotCount} lot${st.lotCount > 1 ? 's' : ''} · ${
                            st.unit === 'kg'
                              ? formatKg(st.materialKg)
                              : formatPieces(st.targetPieces)
                          }`
                        : 'Clear'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Manager Attention Queue</h2>
              <p className="card-subtitle">
                Overdue outside vendor challans &amp; low yarn/fabric stock
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onQuickNewLot}
            >
              + New Lot
            </button>
          </div>

          <div className="alert-list">
            {kpis.openVendorChallans.map((ch) => {
              const overdue =
                ch.expectedReturnDate &&
                kpis.overdueChallans.some((o) => o.id === ch.id);
              return (
                <div
                  key={ch.id}
                  className={`alert-row ${overdue ? 'urgent' : ''}`}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        className="mono"
                        style={{ fontWeight: 700, fontSize: '12.5px' }}
                      >
                        {ch.challanNo || ch.lotCode}
                      </span>
                      <span
                        className={`badge ${overdue ? 'badge-red' : 'badge-copper'}`}
                      >
                        {overdue ? 'Overdue' : 'At Vendor'}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: '13.5px',
                        fontWeight: 600,
                        marginTop: '2px',
                      }}
                    >
                      {ch.vendorName || 'Outside Vendor'} · {ch.stageName}
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {ch.lotCode} ·{' '}
                      {ch.unit === 'kg'
                        ? formatKg(ch.qtyProcessed)
                        : formatPieces(ch.qtyProcessed)}{' '}
                      {ch.expectedReturnDate
                        ? `· Due ${formatShortDate(ch.expectedReturnDate)}`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onNavigate('movements')}
                  >
                    Review
                  </button>
                </div>
              );
            })}

            {kpis.lowStockMaterials.map((mat) => (
              <div key={mat.id} className="alert-row warn">
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <AlertTriangle size={14} color="var(--status-amber)" />
                    <span style={{ fontWeight: 700, fontSize: '13.5px' }}>
                      Low Stock: {mat.name}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {formatKg(mat.stockKg)} remaining (reorder at{' '}
                    {formatKg(mat.reorderLevelKg)}) ·{' '}
                    {formatInr(mat.costPerKgInr)}/kg
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate('inventory')}
                >
                  Restock
                </button>
              </div>
            ))}

            {kpis.openVendorChallans.length === 0 &&
              kpis.lowStockMaterials.length === 0 && (
                <div className="empty-state">
                  <PackageCheck size={28} color="var(--status-green)" />
                  <div style={{ fontWeight: 700 }}>All clear right now</div>
                  <div style={{ fontSize: '13px' }}>
                    No overdue vendor challans or low yarn/fabric alerts.
                  </div>
                </div>
              )}
          </div>
        </div>
      </section>
    </>
  );
};
