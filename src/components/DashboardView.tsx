import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Factory,
  Layers,
  PackageCheck,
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
  yearly: 'Yearly',
};

const GRANULARITY_SUBTITLES: Record<TrendGranularity, string> = {
  daily: 'Last 14 days activity',
  weekly: 'Last 12 weeks trend',
  monthly: 'Last 12 months trend',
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
  const [granularity, setGranularity] = useState<TrendGranularity>('daily');
  const [chartMetric, setChartMetric] = useState<'pieces' | 'kg' | 'costInr'>(
    'pieces'
  );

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
            Production &amp; Vendor Pulse
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            {GRANULARITY_SUBTITLES[granularity]} · {kpis.yarnStartCount} yarn-start &amp;{' '}
            {kpis.fabricStartCount} fabric-start lots
          </div>
        </div>

        <div className="segmented" role="tablist" aria-label="Trend time period">
          {(['daily', 'weekly', 'monthly', 'yearly'] as TrendGranularity[]).map(
            (g) => (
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
            )
          )}
        </div>
      </div>

      {/* Primary KPI Strip */}
      <section className="kpi-grid" aria-label="Key factory metrics">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Output ({GRANULARITY_LABELS[granularity]})</span>
            <PackageCheck size={15} />
          </div>
          <div className="kpi-value tabular">
            {formatPieces(kpis.periodPieces)}
          </div>
          <div className="kpi-meta tabular">
            {formatKg(kpis.periodKg)} fabric/yarn · {kpis.rejectionRatePct}% rej.
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Spend ({GRANULARITY_LABELS[granularity]})</span>
            <TrendingUp size={15} />
          </div>
          <div className="kpi-value tabular">
            {formatCompactInr(kpis.periodCostInr)}
          </div>
          <div className="kpi-meta tabular">
            Avg {formatInr(kpis.avgCostPerPiece)}/pc · Waste{' '}
            {formatKg(kpis.periodWastageKg)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Active WIP Lots</span>
            <Factory size={15} />
          </div>
          <div className="kpi-value tabular">{kpis.activeLotsCount} lots</div>
          <div className="kpi-meta tabular">
            {kpis.lotsInHouseCount} in-house · {kpis.lotsAtVendorsCount} at
            vendors ({formatPieces(kpis.wipPieces)})
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Vendor Challans Open</span>
            <Building2 size={15} />
          </div>
          <div
            className="kpi-value tabular"
            style={{
              color:
                kpis.overdueChallans.length > 0
                  ? 'var(--status-red)'
                  : 'var(--text-primary)',
            }}
          >
            {kpis.openVendorChallans.length} open
          </div>
          <div className="kpi-meta">
            {kpis.overdueChallans.length > 0
              ? `${kpis.overdueChallans.length} overdue return · action needed`
              : `Stock value ${formatCompactInr(kpis.totalInventoryValueInr)}`}
          </div>
        </div>
      </section>

      {/* Main Trend Charts */}
      <section className="two-col">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {GRANULARITY_LABELS[granularity]} Production &amp; Cost Trend
              </h2>
              <p className="card-subtitle">
                Switch between Pieces, Fabric/Yarn kg, and INR Spend
              </p>
            </div>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${chartMetric === 'pieces' ? 'active' : ''}`}
                onClick={() => setChartMetric('pieces')}
              >
                Pieces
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
                  <linearGradient id="knitflowFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#c2512d" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#c2512d" stopOpacity={0.02} />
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
                      return [formatPieces(value), 'Pieces'];
                    if (chartMetric === 'kg') return [formatKg(value), 'Weight'];
                    return [formatInr(value), 'Spend'];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={chartMetric}
                  stroke="#c2512d"
                  strokeWidth={2.5}
                  fill="url(#knitflowFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Internal vs. Outside Vendor Activity</h2>
              <p className="card-subtitle">
                Movement handoffs logged per {granularity.replace('ly', '')}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate('movements')}
            >
              Ledger <ArrowUpRight size={14} />
            </button>
          </div>

          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={trendBuckets}
                margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#e7e2d8"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#535d6e' }}
                  axisLine={{ stroke: '#e4dfd5' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#535d6e' }}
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
                />
                <Bar
                  dataKey="internalMoves"
                  name="In-House Runs"
                  stackId="a"
                  fill="#14213d"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="vendorMoves"
                  name="Vendor Challans"
                  stackId="a"
                  fill="#c2512d"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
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
              className="btn btn-primary btn-sm"
              onClick={() => onQuickLogMove()}
            >
              + Log Move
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
                      <span className="mono" style={{ fontWeight: 700, fontSize: '12.5px' }}>
                        {ch.challanNo || ch.lotCode}
                      </span>
                      <span className={`badge ${overdue ? 'badge-red' : 'badge-copper'}`}>
                        {overdue ? 'Overdue' : 'At Vendor'}
                      </span>
                    </div>
                    <div style={{ fontSize: '13.5px', fontWeight: 600, marginTop: '2px' }}>
                      {ch.vendorName || 'Outside Vendor'} · {ch.stageName}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertTriangle size={14} color="var(--status-amber)" />
                    <span style={{ fontWeight: 700, fontSize: '13.5px' }}>
                      Low Stock: {mat.name}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {formatKg(mat.stockKg)} remaining (reorder at{' '}
                    {formatKg(mat.reorderLevelKg)}) · {formatInr(mat.costPerKgInr)}/kg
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
                  <button
                    type="button"
                    className="btn btn-dark btn-sm"
                    onClick={onQuickNewLot}
                  >
                    Start New Production Lot
                  </button>
                </div>
              )}
          </div>
        </div>
      </section>
    </>
  );
};
