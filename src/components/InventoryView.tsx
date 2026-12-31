import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  Minus,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatCompactInr, formatInr, formatKg } from '../lib/format';
import type { MaterialItem, MaterialType } from '../types/domain';

interface InventoryViewProps {
  materials: MaterialItem[];
  onAddMaterial: () => void;
  onEditMaterial: (item: MaterialItem) => void;
  onDeleteMaterial: (item: MaterialItem) => void;
  onAdjustStock: (item: MaterialItem, deltaKg: number) => void;
}

const TYPE_LABEL: Record<MaterialType, { label: string; cls: string }> = {
  yarn: { label: 'Raw Yarn', cls: 'badge-amber' },
  grey_fabric: { label: 'Grey Fabric', cls: 'badge-neutral' },
  dyed_fabric: { label: 'Ready Dyed Fabric', cls: 'badge-blue' },
  trim: { label: 'Rib / Trim', cls: 'badge-copper' },
};

export const InventoryView: React.FC<InventoryViewProps> = ({
  materials,
  onAddMaterial,
  onEditMaterial,
  onDeleteMaterial,
  onAdjustStock,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MaterialType>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return materials.filter((m) => {
      if (typeFilter !== 'all' && m.materialType !== typeFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.color.toLowerCase().includes(q) ||
        m.gsmOrCount.toLowerCase().includes(q) ||
        m.supplierName.toLowerCase().includes(q)
      );
    });
  }, [materials, query, typeFilter]);

  const totals = useMemo(() => {
    const yarnKg = materials
      .filter((m) => m.materialType === 'yarn')
      .reduce((s, m) => s + m.stockKg, 0);
    const fabricKg = materials
      .filter(
        (m) => m.materialType === 'grey_fabric' || m.materialType === 'dyed_fabric'
      )
      .reduce((s, m) => s + m.stockKg, 0);
    const totalVal = materials.reduce(
      (s, m) => s + m.stockKg * m.costPerKgInr,
      0
    );
    const lowCount = materials.filter(
      (m) => m.stockKg <= m.reorderLevelKg
    ).length;
    return { yarnKg, fabricKg, totalVal, lowCount };
  }, [materials]);

  return (
    <>
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Raw Yarn Stock</div>
          <div className="kpi-value tabular">{formatKg(totals.yarnKg)}</div>
          <div className="kpi-meta">Ready for knitting</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Fabric Rolls Stock</div>
          <div className="kpi-value tabular">{formatKg(totals.fabricKg)}</div>
          <div className="kpi-meta">Grey &amp; ready dyed</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Stock Valuation</div>
          <div className="kpi-value tabular">
            {formatCompactInr(totals.totalVal)}
          </div>
          <div className="kpi-meta">Landed cost (INR)</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Reorder Alerts</div>
          <div
            className="kpi-value tabular"
            style={{
              color:
                totals.lowCount > 0 ? 'var(--status-amber)' : 'var(--status-green)',
            }}
          >
            {totals.lowCount} items
          </div>
          <div className="kpi-meta">At or below threshold</div>
        </div>
      </section>

      <div className="filter-bar">
        <div className="search-box">
          <Search size={16} />
          <input
            id="inventory-search"
            type="search"
            className="search-input"
            placeholder="Search yarn count, GSM, color, supplier..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          id="btn-add-material"
          type="button"
          className="btn btn-primary"
          onClick={onAddMaterial}
        >
          <Plus size={16} /> Add Yarn / Fabric
        </button>
      </div>

      <div className="chip-row">
        {(
          [
            ['all', 'All Stock'],
            ['yarn', 'Raw Yarn'],
            ['dyed_fabric', 'Ready Dyed Fabric'],
            ['grey_fabric', 'Grey Fabric'],
            ['trim', 'Rib & Trims'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            className={`chip ${typeFilter === val ? 'active' : ''}`}
            onClick={() => setTypeFilter(val)}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontWeight: 700 }}>No yarn or fabric items found</div>
          <div style={{ fontSize: '13.5px' }}>
            Track raw yarn cones and ready knitted fabric rolls in kg &amp; ₹/kg.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onAddMaterial}
          >
            <Plus size={16} /> Add First Material
          </button>
        </div>
      ) : (
        <div className="lot-grid">
          {filtered.map((item) => {
            const typeBadge = TYPE_LABEL[item.materialType];
            const isLow = item.stockKg <= item.reorderLevelKg;
            const totalValue = item.stockKg * item.costPerKgInr;
            return (
              <article className="lot-card" key={item.id}>
                <div className="lot-head">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <span className={`badge ${typeBadge.cls}`}>
                        {typeBadge.label}
                      </span>
                      {item.gsmOrCount && (
                        <span className="badge badge-neutral mono">
                          {item.gsmOrCount}
                        </span>
                      )}
                    </div>
                    <h3 className="lot-title" style={{ marginTop: '6px' }}>
                      {item.name}
                    </h3>
                    <div className="lot-buyer">
                      {item.color || 'Raw'}
                      {item.supplierName ? ` · ${item.supplierName}` : ''}
                    </div>
                  </div>
                  {isLow && (
                    <span className="badge badge-amber">
                      <AlertTriangle size={12} /> Low
                    </span>
                  )}
                </div>

                <div className="lot-metrics">
                  <div>
                    <div className="lot-metric-label">In Stock</div>
                    <div className="lot-metric-val tabular">
                      {formatKg(item.stockKg)}
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Rate</div>
                    <div className="lot-metric-val tabular">
                      {formatInr(item.costPerKgInr)}/kg
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Value</div>
                    <div className="lot-metric-val tabular">
                      {formatCompactInr(totalValue)}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Reorder alert at {formatKg(item.reorderLevelKg)}
                  {item.notes ? ` · ${item.notes}` : ''}
                </div>

                <div className="lot-footer">
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onAdjustStock(item, 50)}
                    >
                      <Plus size={13} /> 50 kg
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onAdjustStock(item, -25)}
                      disabled={item.stockKg <= 0}
                    >
                      <Minus size={13} /> 25 kg
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Edit ${item.name}`}
                      onClick={() => onEditMaterial(item)}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Delete ${item.name}`}
                      onClick={() => onDeleteMaterial(item)}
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
