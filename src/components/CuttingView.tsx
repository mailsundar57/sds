import React, { useMemo, useState } from 'react';
import { Copy, Edit3, Plus, Scissors, Search, X } from 'lucide-react';
import {
  addDaysIso,
  formatKg,
  formatPieces,
  formatShortDate,
  todayIsoDate,
} from '../lib/format';
import type { CuttingColorEntry } from '../services/sdsFirestoreService';
import {
  FACTORY_UNITS,
  type CatalogBatch,
  type FabricRoll,
  type FactoryUnit,
  type ProductionLot,
} from '../types/domain';

interface CuttingViewProps {
  fabricRolls: FabricRoll[];
  catalogBatches: CatalogBatch[];
  lots: ProductionLot[];
  defaultUnit: FactoryUnit;
  userEmail: string;
  saving: boolean;
  onCreateCatalogBatch: (params: {
    startLotNo: number;
    styleName: string;
    buyerName: string;
    cuttingUnit: FactoryUnit;
    packSize: number;
    startDate: string;
    dueDate: string;
    notes: string;
    createdByEmail: string;
    colorEntries: CuttingColorEntry[];
  }) => Promise<void>;
  onUpdateCutSizes: (
    lot: ProductionLot,
    sizes: {
      sizeS: number;
      sizeM: number;
      sizeL: number;
      sizeXL: number;
      sizeXXL: number;
    }
  ) => Promise<void>;
}

interface DraftRow {
  rollId: string;
  issuedKg: string;
  sizeS: string;
  sizeM: string;
  sizeL: string;
  sizeXL: string;
  sizeXXL: string;
}

export const CuttingView: React.FC<CuttingViewProps> = ({
  fabricRolls,
  catalogBatches,
  lots,
  defaultUnit,
  userEmail,
  saving,
  onCreateCatalogBatch,
  onUpdateCutSizes,
}) => {
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLot, setEditingLot] = useState<ProductionLot | null>(null);
  const [editSizes, setEditSizes] = useState({
    sizeS: '0',
    sizeM: '0',
    sizeL: '0',
    sizeXL: '0',
    sizeXXL: '0',
  });

  // New Catalog Batch form state
  const nextSuggestedLot = useMemo(() => {
    const maxLot = lots.reduce((m, l) => Math.max(m, l.lotNumber || 0), 1000);
    return maxLot + 1;
  }, [lots]);

  const [startLotNo, setStartLotNo] = useState(String(nextSuggestedLot));
  const [styleName, setStyleName] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [cuttingUnit, setCuttingUnit] = useState<FactoryUnit>(defaultUnit);
  const [packSize, setPackSize] = useState('8');
  const [startDate, setStartDate] = useState(todayIsoDate());
  const [dueDate, setDueDate] = useState(addDaysIso(todayIsoDate(), 14));
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<DraftRow[]>([]);

  const availableRolls = useMemo(
    () => fabricRolls.filter((r) => r.remainingKg > 0),
    [fabricRolls]
  );

  const openNewCatalog = () => {
    setStartLotNo(String(nextSuggestedLot));
    setStyleName('');
    setBuyerName('');
    setCuttingUnit(defaultUnit);
    setPackSize('8');
    setStartDate(todayIsoDate());
    setDueDate(addDaysIso(todayIsoDate(), 14));
    setNotes('');
    setRows([]);
    setModalOpen(true);
  };

  const toggleRollSelection = (roll: FabricRoll) => {
    setRows((prev) => {
      const exists = prev.some((r) => r.rollId === roll.id);
      if (exists) {
        return prev.filter((r) => r.rollId !== roll.id);
      }
      // Prevent duplicate color in the same catalog!
      const colorAlreadyPicked = prev.some((r) => {
        const match = fabricRolls.find((f) => f.id === r.rollId);
        return (
          match &&
          match.color.trim().toLowerCase() === roll.color.trim().toLowerCase()
        );
      });
      if (colorAlreadyPicked) return prev;

      const template = prev[0];
      return [
        ...prev,
        {
          rollId: roll.id,
          issuedKg: template
            ? template.issuedKg
            : String(Math.min(500, roll.remainingKg)),
          sizeS: template ? template.sizeS : '150',
          sizeM: template ? template.sizeM : '300',
          sizeL: template ? template.sizeL : '300',
          sizeXL: template ? template.sizeXL : '150',
          sizeXXL: template ? template.sizeXXL : '100',
        },
      ];
    });
  };

  const copyFirstRowRatioToAll = () => {
    if (rows.length < 2) return;
    const first = rows[0];
    setRows((prev) =>
      prev.map((r, i) =>
        i === 0
          ? r
          : {
              ...r,
              issuedKg: first.issuedKg,
              sizeS: first.sizeS,
              sizeM: first.sizeM,
              sizeL: first.sizeL,
              sizeXL: first.sizeXL,
              sizeXXL: first.sizeXXL,
            }
      )
    );
  };

  const updateRowField = (
    idx: number,
    field: keyof DraftRow,
    val: string
  ) => {
    setRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r))
    );
  };

  const handleSubmitBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const startNum = Math.max(1, Math.round(Number(startLotNo) || 1001));
    if (!styleName.trim() || !buyerName.trim() || rows.length === 0) return;

    const colorEntries: CuttingColorEntry[] = [];
    for (const r of rows) {
      const roll = fabricRolls.find((f) => f.id === r.rollId);
      if (!roll) continue;
      colorEntries.push({
        fabricRoll: roll,
        issuedKg: Math.max(0, Number(r.issuedKg) || 0),
        sizeS: Math.max(0, Math.round(Number(r.sizeS) || 0)),
        sizeM: Math.max(0, Math.round(Number(r.sizeM) || 0)),
        sizeL: Math.max(0, Math.round(Number(r.sizeL) || 0)),
        sizeXL: Math.max(0, Math.round(Number(r.sizeXL) || 0)),
        sizeXXL: Math.max(0, Math.round(Number(r.sizeXXL) || 0)),
      });
    }
    if (colorEntries.length === 0) return;

    await onCreateCatalogBatch({
      startLotNo: startNum,
      styleName,
      buyerName,
      cuttingUnit,
      packSize: Math.max(1, Math.round(Number(packSize) || 8)),
      startDate,
      dueDate,
      notes,
      createdByEmail: userEmail,
      colorEntries,
    });
    setModalOpen(false);
  };

  const openEditCut = (lot: ProductionLot) => {
    setEditingLot(lot);
    setEditSizes({
      sizeS: String(lot.sizeS),
      sizeM: String(lot.sizeM),
      sizeL: String(lot.sizeL),
      sizeXL: String(lot.sizeXL),
      sizeXXL: String(lot.sizeXXL),
    });
  };

  const handleSaveEditCut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLot) return;
    await onUpdateCutSizes(editingLot, {
      sizeS: Math.max(0, Math.round(Number(editSizes.sizeS) || 0)),
      sizeM: Math.max(0, Math.round(Number(editSizes.sizeM) || 0)),
      sizeL: Math.max(0, Math.round(Number(editSizes.sizeL) || 0)),
      sizeXL: Math.max(0, Math.round(Number(editSizes.sizeXL) || 0)),
      sizeXXL: Math.max(0, Math.round(Number(editSizes.sizeXXL) || 0)),
    });
    setEditingLot(null);
  };

  const filteredBatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalogBatches;
    return catalogBatches.filter(
      (b) =>
        b.catalogRange.toLowerCase().includes(q) ||
        b.styleName.toLowerCase().includes(q) ||
        b.buyerName.toLowerCase().includes(q) ||
        b.cuttingUnit.toLowerCase().includes(q)
    );
  }, [catalogBatches, query]);

  return (
    <>
      <div className="filter-bar">
        <div className="search-box">
          <Search size={16} />
          <input
            type="search"
            className="search-input"
            placeholder="Search catalog range (1001-1008), style, buyer, unit..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          id="btn-new-cutting-batch"
          type="button"
          className="btn btn-primary"
          onClick={openNewCatalog}
        >
          <Plus size={16} /> New Cutting Catalog
        </button>
      </div>

      {filteredBatches.length === 0 ? (
        <div className="card empty-state">
          <Scissors size={28} />
          <div style={{ fontWeight: 700 }}>No cutting catalogs yet</div>
          <div style={{ fontSize: '13.5px' }}>
            Issue kg from Fabric Serial Numbers to create a Catalog Range (e.g.
            1001–1008) and record Color × Size cut pieces.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openNewCatalog}
          >
            <Plus size={16} /> Start Cutting Catalog
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredBatches.map((cat) => {
            const catLots = lots
              .filter(
                (l) =>
                  l.catalogId === cat.id || l.catalogRange === cat.catalogRange
              )
              .sort((a, b) => a.lotNumber - b.lotNumber);
            const totalCut = catLots.reduce((s, l) => s + l.cutPieces, 0);

            return (
              <section className="card" key={cat.id}>
                <div className="card-header">
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span className="badge badge-copper mono">
                        Cat {cat.catalogRange}
                      </span>
                      <span className="badge badge-blue">
                        {cat.cuttingUnit}
                      </span>
                      <span className="badge badge-neutral mono">
                        {cat.packSize} pcs/box
                      </span>
                    </div>
                    <h2 className="card-title" style={{ marginTop: '6px' }}>
                      {cat.styleName}
                    </h2>
                    <p className="card-subtitle">
                      {cat.buyerName} · {cat.fabricType} ({cat.gsm}) · Issued{' '}
                      {formatKg(cat.totalIssuedKg)} → Cut{' '}
                      <strong>{formatPieces(totalCut)}</strong> ·{' '}
                      {formatShortDate(cat.startDate)}
                    </p>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Lot No.</th>
                        <th>Color / Serial</th>
                        <th>Issued</th>
                        <th>S</th>
                        <th>M</th>
                        <th>L</th>
                        <th>XL</th>
                        <th>XXL</th>
                        <th>Total Cut</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Edit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {catLots.map((lot) => (
                        <tr key={lot.id}>
                          <td className="mono" style={{ fontWeight: 800 }}>
                            {lot.lotNo}
                          </td>
                          <td>
                            <div style={{ fontWeight: 700 }}>{lot.color}</div>
                            <div
                              className="mono"
                              style={{
                                fontSize: '11.5px',
                                color: 'var(--text-muted)',
                              }}
                            >
                              {lot.fabricSerialNo}
                            </div>
                          </td>
                          <td className="mono">{formatKg(lot.issuedKg)}</td>
                          <td className="mono">{lot.sizeS}</td>
                          <td className="mono">{lot.sizeM}</td>
                          <td className="mono">{lot.sizeL}</td>
                          <td className="mono">{lot.sizeXL}</td>
                          <td className="mono">{lot.sizeXXL}</td>
                          <td className="mono" style={{ fontWeight: 800 }}>
                            {formatPieces(lot.cutPieces)}
                          </td>
                          <td>
                            <span className="badge badge-neutral">
                              {lot.currentLocation}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              aria-label={`Edit cut sizes for ${lot.lotNo}`}
                              onClick={() => openEditCut(lot)}
                            >
                              <Edit3 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* New Cutting Catalog Batch Modal */}
      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="modal-sheet"
            style={{ maxWidth: '760px' }}
            onSubmit={handleSubmitBatch}
          >
            <div className="modal-header">
              <h2 className="modal-title">
                New Cutting Catalog (Sequential Lot Range)
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="ct-start">Starting Lot Number *</label>
                  <input
                    id="ct-start"
                    type="number"
                    min={1}
                    required
                    value={startLotNo}
                    onChange={(e) => setStartLotNo(e.target.value)}
                  />
                  <span className="field-hint mono">
                    Range:{' '}
                    {rows.length > 0
                      ? `${startLotNo} – ${
                          (Number(startLotNo) || 1001) + rows.length - 1
                        } (${rows.length} colors)`
                      : 'Select fabric colors below'}
                  </span>
                </div>

                <div className="field">
                  <label htmlFor="ct-unit">Cutting Unit (Single Unit) *</label>
                  <select
                    id="ct-unit"
                    value={cuttingUnit}
                    onChange={(e) =>
                      setCuttingUnit(e.target.value as FactoryUnit)
                    }
                  >
                    {FACTORY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="ct-style">Catalog / Style Name *</label>
                  <input
                    id="ct-style"
                    required
                    maxLength={120}
                    value={styleName}
                    onChange={(e) => setStyleName(e.target.value)}
                    placeholder="e.g. 180 GSM Classic Crew Neck"
                  />
                </div>
                <div className="field">
                  <label htmlFor="ct-buyer">Buyer / Customer *</label>
                  <input
                    id="ct-buyer"
                    required
                    maxLength={100}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="e.g. MetroMart Wholesale"
                  />
                </div>

                <div className="field">
                  <label htmlFor="ct-pack">
                    Box / Bundle Pack Size (pcs) *
                  </label>
                  <input
                    id="ct-pack"
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={packSize}
                    onChange={(e) => setPackSize(e.target.value)}
                  />
                  <span className="field-hint">
                    e.g. 8 pcs/box for 8-color catalog, or 10 pcs/bundle
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="ct-date">Cutting Date *</label>
                  <input
                    id="ct-date"
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Pick Fabric Serial Numbers (1 unique color per Lot No.) */}
              <div className="field">
                <label>
                  1. Select Fabric Serial Numbers from Godown (Unique Colors)
                </label>
                {availableRolls.length === 0 ? (
                  <div className="alert-row warn">
                    No fabric with remaining kg in Godown. Receive fabric first.
                  </div>
                ) : (
                  <div className="fabric-picker-grid">
                    {availableRolls.map((roll) => {
                      const picked = rows.some((r) => r.rollId === roll.id);
                      return (
                        <button
                          key={roll.id}
                          type="button"
                          className={`fabric-pick-chip ${
                            picked ? 'active' : ''
                          }`}
                          onClick={() => toggleRollSelection(roll)}
                        >
                          <span className="mono" style={{ fontWeight: 700 }}>
                            {roll.fabricSerialNo}
                          </span>
                          <span>{roll.color}</span>
                          <span className="mono" style={{ fontSize: '11px', opacity: 0.8 }}>
                            {formatKg(roll.remainingKg)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Color x Size Cutting Grid */}
              {rows.length > 0 && (
                <div className="field">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <label>
                      2. Enter Issued kg &amp; Cut Pieces (Color × Size)
                    </label>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={copyFirstRowRatioToAll}
                      >
                        <Copy size={13} /> Copy 1st Color Ratio to All
                      </button>
                    )}
                  </div>

                  <div className="table-wrap">
                    <table className="data-table cutting-grid-table">
                      <thead>
                        <tr>
                          <th>Lot</th>
                          <th>Color</th>
                          <th>Issue kg</th>
                          <th>S</th>
                          <th>M</th>
                          <th>L</th>
                          <th>XL</th>
                          <th>XXL</th>
                          <th>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, idx) => {
                          const roll = fabricRolls.find(
                            (f) => f.id === r.rollId
                          );
                          const rowLotNo = (Number(startLotNo) || 1001) + idx;
                          const rowTotal =
                            (Number(r.sizeS) || 0) +
                            (Number(r.sizeM) || 0) +
                            (Number(r.sizeL) || 0) +
                            (Number(r.sizeXL) || 0) +
                            (Number(r.sizeXXL) || 0);
                          return (
                            <tr key={r.rollId}>
                              <td className="mono" style={{ fontWeight: 700 }}>
                                {rowLotNo}
                              </td>
                              <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                                {roll?.color}
                              </td>
                              <td>
                                <input
                                  type="number"
                                  min={1}
                                  max={roll?.remainingKg || 100000}
                                  value={r.issuedKg}
                                  onChange={(e) =>
                                    updateRowField(idx, 'issuedKg', e.target.value)
                                  }
                                  className="grid-num-input"
                                />
                              </td>
                              {(['sizeS', 'sizeM', 'sizeL', 'sizeXL', 'sizeXXL'] as const).map(
                                (sz) => (
                                  <td key={sz}>
                                    <input
                                      type="number"
                                      min={0}
                                      value={r[sz]}
                                      onChange={(e) =>
                                        updateRowField(idx, sz, e.target.value)
                                      }
                                      className="grid-num-input"
                                    />
                                  </td>
                                )
                              )}
                              <td className="mono" style={{ fontWeight: 800 }}>
                                {rowTotal}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || rows.length === 0}
              >
                {saving
                  ? 'Creating Lots...'
                  : `Create ${rows.length} Lot${rows.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Cut Sizes Modal */}
      {editingLot && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-sheet" onSubmit={handleSaveEditCut}>
            <div className="modal-header">
              <h2 className="modal-title">
                Edit Cut Pieces — Lot {editingLot.lotNo} ({editingLot.color})
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setEditingLot(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                {(['sizeS', 'sizeM', 'sizeL', 'sizeXL', 'sizeXXL'] as const).map(
                  (sz) => (
                    <div className="field" key={sz}>
                      <label>{sz.replace('size', 'Size ')}</label>
                      <input
                        type="number"
                        min={0}
                        value={editSizes[sz]}
                        onChange={(e) =>
                          setEditSizes((prev) => ({
                            ...prev,
                            [sz]: e.target.value,
                          }))
                        }
                      />
                    </div>
                  )
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditingLot(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? 'Updating...' : 'Save Cut Counts'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
