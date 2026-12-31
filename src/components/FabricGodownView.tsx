import React, { useMemo, useState } from 'react';
import {
  Camera,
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
  FACTORY_UNITS,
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
  onCreateRoll: (
    data: Omit<FabricRoll, 'id' | 'createdAt' | 'updatedAt'>,
    photoDataUrl?: string
  ) => Promise<void>;
  onDeleteRoll: (roll: FabricRoll) => Promise<void>;
}

export const FabricGodownView: React.FC<FabricGodownViewProps> = ({
  fabricRolls,
  suppliers,
  canViewCosts,
  isManager,
  defaultUnit,
  userEmail,
  saving,
  onCreateRoll,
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

  // Form state
  const [fabricSerialNo, setFabricSerialNo] = useState('');
  const [supplierName, setSupplierName] = useState(
    suppliers[0]?.name || ''
  );
  const [unit, setUnit] = useState<FactoryUnit>(defaultUnit);
  const [fabricType, setFabricType] = useState('100% Cotton Single Jersey');
  const [gsm, setGsm] = useState('180 GSM');
  const [color, setColor] = useState('');
  const [receivedKg, setReceivedKg] = useState('2000');
  const [rolls, setRolls] = useState('80');
  const [accessory1, setAccessory1] = useState('');
  const [accessory2, setAccessory2] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [billId, setBillId] = useState('');
  const [receivedDate, setReceivedDate] = useState(todayIsoDate());
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoError, setPhotoError] = useState<string>('');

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

  const openNewModal = () => {
    const nextNum = 810 + fabricRolls.length;
    setFabricSerialNo(`FAB-${nextNum}`);
    setSupplierName(suppliers[0]?.name || '');
    setUnit(defaultUnit);
    setColor('');
    setReceivedKg('2000');
    setRolls('80');
    setAccessory1('');
    setAccessory2('');
    setAmountInr('');
    setBillId('');
    setReceivedDate(todayIsoDate());
    setNotes('');
    setPhotoDataUrl('');
    setPhotoError('');
    setModalOpen(true);
  };

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      const compressed = await compressImageToDataUrl(file);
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
    const cleanSerial = fabricSerialNo
      .trim()
      .replace(/[^A-Za-z0-9_-]/g, '-');
    const kg = Math.max(0, Number(receivedKg) || 0);
    if (!cleanSerial || !supplierName.trim() || !color.trim() || kg <= 0) return;

    await onCreateRoll(
      {
        fabricSerialNo: cleanSerial.slice(0, 40),
        supplierName: supplierName.trim().slice(0, 120),
        unit,
        fabricType: fabricType.trim().slice(0, 80),
        gsm: gsm.trim().slice(0, 30),
        color: color.trim().slice(0, 60),
        receivedKg: kg,
        issuedKg: 0,
        remainingKg: kg,
        rolls: Math.max(0, Math.round(Number(rolls) || 0)),
        accessory1: accessory1.trim().slice(0, 120),
        accessory2: accessory2.trim().slice(0, 120),
        amountInr: Math.max(0, Number(amountInr) || 0),
        billId: billId.trim().slice(0, 60),
        hasPhoto: Boolean(photoDataUrl),
        receivedDate,
        receivedByEmail: userEmail,
        notes: notes.trim().slice(0, 400),
      },
      photoDataUrl || undefined
    );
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
        'Accessory 2',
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
        r.accessory2,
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
            placeholder="Search Fabric Serial No., color, supplier, GSM, accessory..."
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
          onClick={openNewModal}
        >
          <Plus size={16} /> Receive Fabric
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
            Receive incoming fabric rolls, assign a Fabric Serial Number per
            color, and log accessories &amp; DC details.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openNewModal}
          >
            <Plus size={16} /> Receive First Fabric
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
                        </span>
                      )}
                      {roll.accessory2 && (
                        <span className="badge badge-amber">
                          Acc 2: {roll.accessory2}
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

      {/* Receive Fabric Modal */}
      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-sheet" onSubmit={handleSubmit}>
            <div className="modal-header">
              <h2 className="modal-title">Receive Fabric into Godown</h2>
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
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="fb-serial">Fabric Serial No. *</label>
                  <input
                    id="fb-serial"
                    required
                    maxLength={40}
                    value={fabricSerialNo}
                    onChange={(e) => setFabricSerialNo(e.target.value)}
                    placeholder="e.g. FAB-809"
                  />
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

                <div className="field full">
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
                  <label htmlFor="fb-color">Fabric Color *</label>
                  <input
                    id="fb-color"
                    required
                    maxLength={60}
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder="e.g. Navy Blue"
                  />
                </div>
                <div className="field">
                  <label htmlFor="fb-type">Kind / Type of Fabric *</label>
                  <input
                    id="fb-type"
                    required
                    maxLength={80}
                    value={fabricType}
                    onChange={(e) => setFabricType(e.target.value)}
                    placeholder="e.g. 100% Cotton Single Jersey"
                  />
                </div>

                <div className="field">
                  <label htmlFor="fb-gsm">GSM *</label>
                  <input
                    id="fb-gsm"
                    required
                    maxLength={30}
                    value={gsm}
                    onChange={(e) => setGsm(e.target.value)}
                    placeholder="e.g. 180 GSM"
                  />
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
                  <label htmlFor="fb-kg">Weight Entering (kg) *</label>
                  <input
                    id="fb-kg"
                    type="number"
                    min={1}
                    step="0.5"
                    required
                    value={receivedKg}
                    onChange={(e) => setReceivedKg(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="fb-rolls">Number of Rolls *</label>
                  <input
                    id="fb-rolls"
                    type="number"
                    min={0}
                    required
                    value={rolls}
                    onChange={(e) => setRolls(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="fb-acc1">Accessory 1 (Name)</label>
                  <input
                    id="fb-acc1"
                    maxLength={120}
                    value={accessory1}
                    onChange={(e) => setAccessory1(e.target.value)}
                    placeholder="e.g. Matching 1x1 Neck Rib"
                  />
                </div>
                <div className="field">
                  <label htmlFor="fb-acc2">Accessory 2 (Name)</label>
                  <input
                    id="fb-acc2"
                    maxLength={120}
                    value={accessory2}
                    onChange={(e) => setAccessory2(e.target.value)}
                    placeholder="e.g. Woven Main Label / Buttons"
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
                <div className="field">
                  <label htmlFor="fb-amount">Amount in INR ₹ (Optional)</label>
                  <input
                    id="fb-amount"
                    type="number"
                    min={0}
                    value={amountInr}
                    onChange={(e) => setAmountInr(e.target.value)}
                    placeholder="Optional"
                  />
                </div>

                <div className="field full">
                  <label htmlFor="fb-photo">
                    Photo of DC / Bill (Optional — Camera / Gallery)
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
                    <span style={{ fontSize: '12px', color: 'var(--status-red)' }}>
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

                <div className="field full">
                  <label htmlFor="fb-notes">Notes (Optional)</label>
                  <textarea
                    id="fb-notes"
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
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Fabric Entry'}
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
