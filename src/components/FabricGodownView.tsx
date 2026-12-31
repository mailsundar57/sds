import React, { useMemo, useState } from 'react';
import {
  Camera,
  Copy,
  Download,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  exportRowsToCsv,
  formatInr,
  formatKg,
  formatShortDate,
  todayIsoDate,
} from '../lib/format';
import {
  compressImageToDataUrl,
  getFabricPhoto,
} from '../services/sdsFirestoreService';
import {
  FABRIC_TYPES,
  FACTORY_UNITS,
  STANDARD_COLORS,
  STANDARD_GSMS,
  type FabricRoll,
  type FactoryUnit,
  type Vendor,
} from '../types/domain';

interface FabricGodownViewProps {
  fabricRolls: FabricRoll[];
  suppliers: Vendor[];
  canViewCosts: boolean;
  isManager: boolean;
  defaultUnit: FactoryUnit;
  userEmail: string;
  saving: boolean;
  onCreateRollBatch: (
    items: Omit<FabricRoll, 'id' | 'createdAt' | 'updatedAt'>[],
    photoDataUrl?: string
  ) => Promise<void>;
  onDeleteRoll: (roll: FabricRoll) => Promise<void>;
}

interface BatchColorRow {
  key: string;
  fabricSerialNo: string;
  colorSelect: string;
  customColor: string;
  receivedKg: string;
  rolls: string;
}

const CUSTOM_OPTION = '__custom__';

function getNextSerialNumber(rolls: FabricRoll[]): number {
  let maxNum = 800;
  for (const r of rolls) {
    const match = r.fabricSerialNo.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return maxNum + 1;
}

function resolvedColor(row: BatchColorRow): string {
  return row.colorSelect === CUSTOM_OPTION
    ? row.customColor.trim()
    : row.colorSelect;
}

export const FabricGodownView: React.FC<FabricGodownViewProps> = ({
  fabricRolls,
  suppliers,
  canViewCosts,
  isManager,
  defaultUnit,
  userEmail,
  saving,
  onCreateRollBatch,
  onDeleteRoll,
}) => {
  const [query, setQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState<'all' | FactoryUnit>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [photoModal, setPhotoModal] = useState<{
    title: string;
    dataUrl: string;
  } | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);

  // Shared Batch Header fields
  const [supplierName, setSupplierName] = useState(suppliers[0]?.name || '');
  const [unit, setUnit] = useState<FactoryUnit>(defaultUnit);
  const [fabricTypeSelect, setFabricTypeSelect] = useState(FABRIC_TYPES[0]);
  const [customFabricType, setCustomFabricType] = useState('');
  const [gsmSelect, setGsmSelect] = useState('180 GSM');
  const [customGsm, setCustomGsm] = useState('');
  const [accessory1, setAccessory1] = useState('');
  const [accessory1Qty, setAccessory1Qty] = useState('0');
  const [accessory2, setAccessory2] = useState('');
  const [accessory2Qty, setAccessory2Qty] = useState('0');
  const [totalAmountInr, setTotalAmountInr] = useState('');
  const [billId, setBillId] = useState('');
  const [receivedDate, setReceivedDate] = useState(todayIsoDate());
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoError, setPhotoError] = useState<string>('');

  // Multi-color batch rows
  const [colorRows, setColorRows] = useState<BatchColorRow[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fabricRolls.filter((r) => {
      if (unitFilter !== 'all' && r.unit !== unitFilter) return false;
      if (!q) return true;
      return (
        r.fabricSerialNo.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        r.color.toLowerCase().includes(q) ||
        r.fabricType.toLowerCase().includes(q) ||
        r.gsm.toLowerCase().includes(q) ||
        r.accessory1.toLowerCase().includes(q) ||
        r.accessory2.toLowerCase().includes(q) ||
        r.billId.toLowerCase().includes(q)
      );
    });
  }, [fabricRolls, query, unitFilter]);

  const totals = useMemo(() => {
    const totalReceived = filtered.reduce((s, r) => s + r.receivedKg, 0);
    const totalIssued = filtered.reduce((s, r) => s + r.issuedKg, 0);
    const totalRemaining = filtered.reduce((s, r) => s + r.remainingKg, 0);
    const totalRolls = filtered.reduce((s, r) => s + r.rolls, 0);
    return { totalReceived, totalIssued, totalRemaining, totalRolls };
  }, [filtered]);

  const buildRowsForCount = (count: number) => {
    const baseNum = getNextSerialNumber(fabricRolls);
    setColorRows((prev) => {
      const next: BatchColorRow[] = [];
      for (let i = 0; i < count; i++) {
        if (prev[i]) {
          next.push(prev[i]);
        } else {
          const template = prev[0];
          next.push({
            key: `row-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            fabricSerialNo: `FAB-${baseNum + i}`,
            colorSelect: STANDARD_COLORS[i % STANDARD_COLORS.length],
            customColor: '',
            receivedKg: template?.receivedKg || '500',
            rolls: template?.rolls || '20',
          });
        }
      }
      return next;
    });
  };

  const openNewModal = (initialCount = 5) => {
    const baseNum = getNextSerialNumber(fabricRolls);
    setSupplierName(suppliers[0]?.name || '');
    setUnit(defaultUnit);
    setFabricTypeSelect(FABRIC_TYPES[0]);
    setCustomFabricType('');
    setGsmSelect('180 GSM');
    setCustomGsm('');
    setAccessory1('');
    setAccessory1Qty('0');
    setAccessory2('');
    setAccessory2Qty('0');
    setTotalAmountInr('');
    setBillId('');
    setReceivedDate(todayIsoDate());
    setNotes('');
    setPhotoDataUrl('');
    setPhotoError('');
    setColorRows(
      Array.from({ length: initialCount }, (_, i) => ({
        key: `row-${Date.now()}-${i}`,
        fabricSerialNo: `FAB-${baseNum + i}`,
        colorSelect: STANDARD_COLORS[i % STANDARD_COLORS.length],
        customColor: '',
        receivedKg: '500',
        rolls: '20',
      }))
    );
    setModalOpen(true);
  };

  const addSingleColorRow = () => {
    setColorRows((prev) => {
      const baseNum = getNextSerialNumber(fabricRolls);
      const lastSerialMatch =
        prev[prev.length - 1]?.fabricSerialNo.match(/(\d+)$/);
      const nextNum = lastSerialMatch
        ? Number(lastSerialMatch[1]) + 1
        : baseNum + prev.length;
      const template = prev[0];
      const usedColors = new Set(prev.map((r) => r.colorSelect));
      const nextColor =
        STANDARD_COLORS.find((c) => !usedColors.has(c)) ||
        STANDARD_COLORS[prev.length % STANDARD_COLORS.length];
      return [
        ...prev,
        {
          key: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fabricSerialNo: `FAB-${nextNum}`,
          colorSelect: nextColor,
          customColor: '',
          receivedKg: template?.receivedKg || '500',
          rolls: template?.rolls || '20',
        },
      ];
    });
  };

  const removeColorRow = (key: string) => {
    setColorRows((prev) =>
      prev.length <= 1 ? prev : prev.filter((r) => r.key !== key)
    );
  };

  const updateColorRow = (
    key: string,
    field: keyof Omit<BatchColorRow, 'key'>,
    value: string
  ) => {
    setColorRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, [field]: value } : r))
    );
  };

  const copyFirstRowWeightToAll = () => {
    if (colorRows.length < 2) return;
    const first = colorRows[0];
    setColorRows((prev) =>
      prev.map((r, i) =>
        i === 0
          ? r
          : { ...r, receivedKg: first.receivedKg, rolls: first.rolls }
      )
    );
  };

  const batchPreview = useMemo(() => {
    const validRows = colorRows.filter(
      (r) => resolvedColor(r).length > 0 && (Number(r.receivedKg) || 0) > 0
    );
    const totalKg = validRows.reduce(
      (s, r) => s + (Number(r.receivedKg) || 0),
      0
    );
    const totalRolls = validRows.reduce(
      (s, r) => s + Math.round(Number(r.rolls) || 0),
      0
    );
    return { count: validRows.length, totalKg, totalRolls };
  }, [colorRows]);

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      const compressed = await compressImageToDataUrl(file, 800, 0.58);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Unable to process photo'
      );
    }
  };

  const handleViewPhoto = async (roll: FabricRoll) => {
    setLoadingPhoto(true);
    try {
      const url = await getFabricPhoto(roll.id);
      if (url) {
        setPhotoModal({
          title: `${roll.fabricSerialNo} · ${roll.billId || 'DC / Bill Photo'}`,
          dataUrl: url,
        });
      }
    } finally {
      setLoadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalFabricType =
      fabricTypeSelect === CUSTOM_OPTION
        ? customFabricType.trim()
        : fabricTypeSelect;
    const finalGsm =
      gsmSelect === CUSTOM_OPTION ? customGsm.trim() : gsmSelect;

    if (!supplierName.trim() || !finalFabricType || !finalGsm) return;

    const validRows = colorRows.filter(
      (r) => resolvedColor(r).length > 0 && (Number(r.receivedKg) || 0) > 0
    );
    if (validRows.length === 0) return;

    const totalBatchKg = validRows.reduce(
      (s, r) => s + Math.max(0, Number(r.receivedKg) || 0),
      0
    );
    const batchAmt = Math.max(0, Number(totalAmountInr) || 0);
    const acc1Qty = Math.max(0, Math.round(Number(accessory1Qty) || 0));
    const acc2Qty = Math.max(0, Math.round(Number(accessory2Qty) || 0));

    const payload: Omit<FabricRoll, 'id' | 'createdAt' | 'updatedAt'>[] =
      validRows.map((row, idx) => {
        const cleanSerial =
          row.fabricSerialNo.trim().replace(/[^A-Za-z0-9_-]/g, '-') ||
          `FAB-${getNextSerialNumber(fabricRolls) + idx}`;
        const kg = Math.max(0, Number(row.receivedKg) || 0);
        const allocatedAmt =
          batchAmt > 0 && totalBatchKg > 0
            ? Math.round((batchAmt * kg) / totalBatchKg)
            : 0;

        return {
          fabricSerialNo: cleanSerial.slice(0, 40),
          supplierName: supplierName.trim().slice(0, 120),
          unit,
          fabricType: finalFabricType.slice(0, 80),
          gsm: finalGsm.slice(0, 30),
          color: resolvedColor(row).slice(0, 60),
          receivedKg: kg,
          issuedKg: 0,
          remainingKg: kg,
          rolls: Math.max(0, Math.round(Number(row.rolls) || 0)),
          accessory1: accessory1.trim().slice(0, 120),
          accessory1Qty: acc1Qty,
          accessory2: accessory2.trim().slice(0, 120),
          accessory2Qty: acc2Qty,
          amountInr: allocatedAmt,
          billId: billId.trim().slice(0, 60),
          hasPhoto: Boolean(photoDataUrl),
          receivedDate,
          receivedByEmail: userEmail,
          notes: notes.trim().slice(0, 400),
        };
      });

    await onCreateRollBatch(payload, photoDataUrl || undefined);
    setModalOpen(false);
  };

  const handleExport = () => {
    exportRowsToCsv(
      `sds-garments-fabric-godown-${todayIsoDate()}.csv`,
      [
        'Fabric Serial No',
        'Supplier',
        'Unit',
        'Fabric Type',
        'GSM',
        'Color',
        'Received kg',
        'Issued kg',
        'Remaining kg',
        'Rolls',
        'Accessory 1',
        'Accessory 1 Qty',
        'Accessory 2',
        'Accessory 2 Qty',
        'Bill / DC ID',
        ...(canViewCosts ? ['Amount (INR)'] : []),
        'Date Received',
      ],
      filtered.map((r) => [
        r.fabricSerialNo,
        r.supplierName,
        r.unit,
        r.fabricType,
        r.gsm,
        r.color,
        r.receivedKg,
        r.issuedKg,
        r.remainingKg,
        r.rolls,
        r.accessory1,
        r.accessory1Qty || 0,
        r.accessory2,
        r.accessory2Qty || 0,
        r.billId,
        ...(canViewCosts ? [r.amountInr] : []),
        r.receivedDate,
      ])
    );
  };

  return (
    <>
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Available in Godown</div>
          <div className="kpi-value tabular">
            {formatKg(totals.totalRemaining)}
          </div>
          <div className="kpi-meta">{filtered.length} Fabric Serial Nos.</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Received</div>
          <div className="kpi-value tabular">
            {formatKg(totals.totalReceived)}
          </div>
          <div className="kpi-meta">{totals.totalRolls} rolls logged</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Issued to Cutting</div>
          <div className="kpi-value tabular">{formatKg(totals.totalIssued)}</div>
          <div className="kpi-meta">Allocated across Catalog Lots</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Units Active</div>
          <div className="kpi-value tabular">4 Units</div>
          <div className="kpi-meta">Unit 1 – Unit 4 Godowns</div>
        </div>
      </section>

      <div className="filter-bar">
        <div className="search-box">
          <Search size={16} />
          <input
            type="search"
            className="search-input"
            placeholder="Search Fabric Serial No., color, supplier, GSM, accessory, DC..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleExport}
          disabled={filtered.length === 0}
        >
          <Download size={15} /> CSV
        </button>
        <button
          id="btn-receive-fabric"
          type="button"
          className="btn btn-primary"
          onClick={() => openNewModal(5)}
        >
          <Plus size={16} /> Receive Fabric Batch
        </button>
      </div>

      <div className="chip-row">
        <button
          type="button"
          className={`chip ${unitFilter === 'all' ? 'active' : ''}`}
          onClick={() => setUnitFilter('all')}
        >
          All Units
        </button>
        {FACTORY_UNITS.map((u) => (
          <button
            key={u}
            type="button"
            className={`chip ${unitFilter === u ? 'active' : ''}`}
            onClick={() => setUnitFilter(u)}
          >
            {u}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontWeight: 700 }}>No fabric entries in Godown yet</div>
          <div style={{ fontSize: '13.5px' }}>
            Receive incoming fabric batches (5, 6, 8, or any number of colors),
            assign Fabric Serial Numbers, and log accessories &amp; DC details.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openNewModal(5)}
          >
            <Plus size={16} /> Receive First Fabric Batch
          </button>
        </div>
      ) : (
        <div className="lot-grid">
          {filtered.map((roll) => {
            const pctLeft =
              roll.receivedKg > 0
                ? Math.round((roll.remainingKg / roll.receivedKg) * 100)
                : 0;
            return (
              <article className="lot-card" key={roll.id}>
                <div className="lot-head">
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span className="lot-code mono">
                        {roll.fabricSerialNo}
                      </span>
                      <span className="badge badge-blue">{roll.unit}</span>
                      <span className="badge badge-neutral mono">
                        {roll.gsm}
                      </span>
                    </div>
                    <h3 className="lot-title">
                      {roll.color} · {roll.fabricType}
                    </h3>
                    <div className="lot-buyer">
                      From: <strong>{roll.supplierName}</strong> ·{' '}
                      {formatShortDate(roll.receivedDate)}
                    </div>
                  </div>
                  <span
                    className={`badge ${
                      roll.remainingKg > 0 ? 'badge-green' : 'badge-neutral'
                    }`}
                  >
                    {roll.remainingKg > 0 ? `${pctLeft}% left` : 'Used Up'}
                  </span>
                </div>

                <div className="lot-metrics">
                  <div>
                    <div className="lot-metric-label">Received</div>
                    <div className="lot-metric-val tabular">
                      {formatKg(roll.receivedKg)}
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Issued</div>
                    <div className="lot-metric-val tabular">
                      {formatKg(roll.issuedKg)}
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Balance</div>
                    <div
                      className="lot-metric-val tabular"
                      style={{ color: 'var(--status-green)' }}
                    >
                      {formatKg(roll.remainingKg)}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    fontSize: '12.5px',
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '3px',
                  }}
                >
                  <div>
                    <strong>Rolls:</strong> {roll.rolls}
                    {roll.billId ? ` · Bill/DC: ${roll.billId}` : ''}
                    {canViewCosts && roll.amountInr > 0
                      ? ` · ${formatInr(roll.amountInr)}`
                      : ''}
                  </div>
                  {(roll.accessory1 || roll.accessory2) && (
                    <div
                      style={{
                        display: 'flex',
                        gap: '6px',
                        flexWrap: 'wrap',
                        marginTop: '2px',
                      }}
                    >
                      {roll.accessory1 && (
                        <span className="badge badge-amber">
                          Acc 1: {roll.accessory1}
                          {(roll.accessory1Qty || 0) > 0
                            ? ` × ${(roll.accessory1Qty || 0).toLocaleString('en-IN')}`
                            : ''}
                        </span>
                      )}
                      {roll.accessory2 && (
                        <span className="badge badge-amber">
                          Acc 2: {roll.accessory2}
                          {(roll.accessory2Qty || 0) > 0
                            ? ` × ${(roll.accessory2Qty || 0).toLocaleString('en-IN')}`
                            : ''}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="lot-footer">
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {roll.hasPhoto && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={loadingPhoto}
                        onClick={() => handleViewPhoto(roll)}
                      >
                        <ImageIcon size={14} /> View DC Photo
                      </button>
                    )}
                  </div>
                  {isManager && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Delete ${roll.fabricSerialNo}`}
                      onClick={() => onDeleteRoll(roll)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Receive Fabric Batch Modal (1 to N colors in one go) */}
      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="modal-sheet"
            style={{ maxWidth: '760px' }}
            onSubmit={handleSubmit}
          >
            <div className="modal-header">
              <h2 className="modal-title">Receive Fabric Batch into Godown</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              {/* Shared Batch Info */}
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="fb-supplier">
                    Received From (Fabric Company) *
                  </label>
                  <input
                    id="fb-supplier"
                    list="supplier-options"
                    required
                    maxLength={120}
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="e.g. XYZ Fabric Company"
                  />
                  <datalist id="supplier-options">
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>

                <div className="field">
                  <label htmlFor="fb-unit">Unit / Godown *</label>
                  <select
                    id="fb-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as FactoryUnit)}
                  >
                    {FACTORY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Fabric Type Dropdown (Cotton + 5 Polyester Sports Fabrics) */}
                <div className="field">
                  <label htmlFor="fb-type">Kind / Type of Fabric *</label>
                  <select
                    id="fb-type"
                    value={fabricTypeSelect}
                    onChange={(e) => setFabricTypeSelect(e.target.value)}
                  >
                    {FABRIC_TYPES.map((ft) => (
                      <option key={ft} value={ft}>
                        {ft}
                      </option>
                    ))}
                    <option value={CUSTOM_OPTION}>Other / Custom...</option>
                  </select>
                  {fabricTypeSelect === CUSTOM_OPTION && (
                    <input
                      required
                      maxLength={80}
                      value={customFabricType}
                      onChange={(e) => setCustomFabricType(e.target.value)}
                      placeholder="Enter custom fabric type"
                      style={{ marginTop: '6px' }}
                    />
                  )}
                </div>

                {/* GSM Dropdown */}
                <div className="field">
                  <label htmlFor="fb-gsm">GSM *</label>
                  <select
                    id="fb-gsm"
                    value={gsmSelect}
                    onChange={(e) => setGsmSelect(e.target.value)}
                  >
                    {STANDARD_GSMS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                    <option value={CUSTOM_OPTION}>Other / Custom GSM...</option>
                  </select>
                  {gsmSelect === CUSTOM_OPTION && (
                    <input
                      required
                      maxLength={30}
                      value={customGsm}
                      onChange={(e) => setCustomGsm(e.target.value)}
                      placeholder="e.g. 190 GSM"
                      style={{ marginTop: '6px' }}
                    />
                  )}
                </div>

                {/* Accessory 1 Name + Quantity Counter */}
                <div className="field">
                  <label htmlFor="fb-acc1">Accessory 1 (Name &amp; Qty)</label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      id="fb-acc1"
                      maxLength={120}
                      value={accessory1}
                      onChange={(e) => setAccessory1(e.target.value)}
                      placeholder="e.g. Neck Rib / Collar"
                      style={{ flex: 1 }}
                    />
                    <input
                      id="fb-acc1-qty"
                      type="number"
                      min={0}
                      value={accessory1Qty}
                      onChange={(e) => setAccessory1Qty(e.target.value)}
                      placeholder="Qty"
                      aria-label="Accessory 1 Quantity"
                      className="mono"
                      style={{ width: '92px' }}
                    />
                  </div>
                </div>

                {/* Accessory 2 Name + Quantity Counter */}
                <div className="field">
                  <label htmlFor="fb-acc2">Accessory 2 (Name &amp; Qty)</label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      id="fb-acc2"
                      maxLength={120}
                      value={accessory2}
                      onChange={(e) => setAccessory2(e.target.value)}
                      placeholder="e.g. Main Label / Buttons"
                      style={{ flex: 1 }}
                    />
                    <input
                      id="fb-acc2-qty"
                      type="number"
                      min={0}
                      value={accessory2Qty}
                      onChange={(e) => setAccessory2Qty(e.target.value)}
                      placeholder="Qty"
                      aria-label="Accessory 2 Quantity"
                      className="mono"
                      style={{ width: '92px' }}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="fb-date">Date Received *</label>
                  <input
                    id="fb-date"
                    type="date"
                    required
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="fb-bill">Bill / DC Number (Optional)</label>
                  <input
                    id="fb-bill"
                    maxLength={60}
                    value={billId}
                    onChange={(e) => setBillId(e.target.value)}
                    placeholder="e.g. DC-4021"
                  />
                </div>
              </div>

              {/* Colors in This Batch */}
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
                  <label>Colors in This Batch ({colorRows.length})</label>
                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                    {([1, 5, 6, 8] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        className={`chip ${
                          colorRows.length === cnt ? 'active' : ''
                        }`}
                        style={{
                          minHeight: '28px',
                          padding: '3px 10px',
                          fontSize: '12px',
                        }}
                        onClick={() => buildRowsForCount(cnt)}
                      >
                        {cnt === 1 ? 'Single' : `${cnt} Colors`}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={addSingleColorRow}
                    >
                      <Plus size={13} /> Row
                    </button>
                    {colorRows.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={copyFirstRowWeightToAll}
                      >
                        <Copy size={13} /> Copy 1st kg/rolls
                      </button>
                    )}
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="data-table cutting-grid-table">
                    <thead>
                      <tr>
                        <th>Serial No. *</th>
                        <th>Color *</th>
                        <th>Weight (kg) *</th>
                        <th>Rolls</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {colorRows.map((row) => (
                        <tr key={row.key}>
                          <td>
                            <input
                              required
                              maxLength={40}
                              value={row.fabricSerialNo}
                              onChange={(e) =>
                                updateColorRow(
                                  row.key,
                                  'fabricSerialNo',
                                  e.target.value
                                )
                              }
                              className="mono"
                              style={{
                                width: '108px',
                                minHeight: '36px',
                                padding: '5px 8px',
                                fontSize: '13px',
                              }}
                            />
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <select
                                value={row.colorSelect}
                                onChange={(e) =>
                                  updateColorRow(
                                    row.key,
                                    'colorSelect',
                                    e.target.value
                                  )
                                }
                                style={{
                                  minWidth: '140px',
                                  minHeight: '36px',
                                  padding: '5px 8px',
                                  fontSize: '13px',
                                }}
                              >
                                {STANDARD_COLORS.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                                <option value={CUSTOM_OPTION}>
                                  Other / Custom...
                                </option>
                              </select>
                              {row.colorSelect === CUSTOM_OPTION && (
                                <input
                                  required
                                  maxLength={60}
                                  value={row.customColor}
                                  onChange={(e) =>
                                    updateColorRow(
                                      row.key,
                                      'customColor',
                                      e.target.value
                                    )
                                  }
                                  placeholder="Type custom color"
                                  style={{
                                    minHeight: '34px',
                                    padding: '4px 8px',
                                    fontSize: '12.5px',
                                  }}
                                />
                              )}
                            </div>
                          </td>
                          <td>
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={row.receivedKg}
                              onChange={(e) =>
                                updateColorRow(
                                  row.key,
                                  'receivedKg',
                                  e.target.value
                                )
                              }
                              className="grid-num-input"
                              style={{ width: '82px' }}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min={0}
                              value={row.rolls}
                              onChange={(e) =>
                                updateColorRow(row.key, 'rolls', e.target.value)
                              }
                              className="grid-num-input"
                              style={{ width: '64px' }}
                            />
                          </td>
                          <td>
                            {colorRows.length > 1 && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon"
                                aria-label="Remove color row"
                                onClick={() => removeColorRow(row.key)}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Live Batch Total Summary */}
                <div className="calc-preview" style={{ marginTop: '6px' }}>
                  <div>
                    <div className="lot-metric-label">Colors Ready</div>
                    <div
                      className="mono"
                      style={{ fontWeight: 800, fontSize: '15px' }}
                    >
                      {batchPreview.count} / {colorRows.length}
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Batch Total Weight</div>
                    <div
                      className="mono"
                      style={{
                        fontWeight: 800,
                        fontSize: '15px',
                        color: 'var(--status-green)',
                      }}
                    >
                      {formatKg(batchPreview.totalKg)}
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Batch Total Rolls</div>
                    <div
                      className="mono"
                      style={{ fontWeight: 800, fontSize: '15px' }}
                    >
                      {batchPreview.totalRolls} rolls
                    </div>
                  </div>
                </div>
              </div>

              {/* Optional Total Bill Amount & Photo */}
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="fb-amount">
                    Total Batch Bill Amount ₹ (Optional)
                  </label>
                  <input
                    id="fb-amount"
                    type="number"
                    min={0}
                    value={totalAmountInr}
                    onChange={(e) => setTotalAmountInr(e.target.value)}
                    placeholder="Auto-split by kg across colors"
                  />
                </div>
                <div className="field">
                  <label htmlFor="fb-notes">Batch Notes (Optional)</label>
                  <input
                    id="fb-notes"
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Shade note, transport, etc."
                  />
                </div>

                <div className="field full">
                  <label htmlFor="fb-photo">
                    Photo of DC / Bill (Optional — applies to batch)
                  </label>
                  <label className="photo-upload-box" htmlFor="fb-photo">
                    <Camera size={18} />
                    <span>
                      {photoDataUrl
                        ? 'DC Photo attached — tap to replace'
                        : 'Tap to snap or upload DC / Bill photo'}
                    </span>
                    <input
                      id="fb-photo"
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoPick}
                      style={{ display: 'none' }}
                    />
                  </label>
                  {photoError && (
                    <span
                      style={{ fontSize: '12px', color: 'var(--status-red)' }}
                    >
                      {photoError}
                    </span>
                  )}
                  {photoDataUrl && (
                    <img
                      src={photoDataUrl}
                      alt="DC preview"
                      className="dc-thumb"
                    />
                  )}
                </div>
              </div>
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
                disabled={saving || batchPreview.count === 0}
              >
                {saving
                  ? 'Saving Batch...'
                  : batchPreview.count === 1
                  ? 'Save 1 Fabric Entry'
                  : `Save ${batchPreview.count} Colors to Godown`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Photo Lightbox */}
      {photoModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setPhotoModal(null)}
        >
          <div
            className="modal-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '680px' }}
          >
            <div className="modal-header">
              <h2 className="modal-title">{photoModal.title}</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setPhotoModal(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ alignItems: 'center' }}>
              <img
                src={photoModal.dataUrl}
                alt={photoModal.title}
                style={{ width: '100%', borderRadius: '10px' }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
