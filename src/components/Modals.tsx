import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  addDaysIso,
  computeBundleSplit,
  formatInr,
  formatPieces,
  todayIsoDate,
} from '../lib/format';
import {
  isCuttingStage,
  isFinishingOrDispatchStage,
  isPostCuttingStage,
} from '../services/analyticsService';
import type {
  LocationType,
  LotPriority,
  LotStatus,
  MaterialItem,
  MaterialType,
  MovementDirection,
  MovementRecord,
  MovementStatus,
  ProductionLot,
  StageCategory,
  StartSource,
  TrackingUnit,
  Vendor,
  WorkflowStage,
} from '../types/domain';

/* ---------------- Lot Modal ---------------- */
interface LotModalProps {
  initial?: ProductionLot | null;
  stages: WorkflowStage[];
  vendors: Vendor[];
  saving: boolean;
  onClose: () => void;
  onSave: (
    payload: Omit<ProductionLot, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => void;
}

export const LotModal: React.FC<LotModalProps> = ({
  initial,
  stages,
  vendors,
  saving,
  onClose,
  onSave,
}) => {
  const today = todayIsoDate();
  const activeStages = stages
    .filter((s) => s.isActive)
    .sort((a, b) => a.order - b.order);

  const [lotCode, setLotCode] = useState(
    initial?.lotCode || `LOT-${Math.floor(2625 + Math.random() * 350)}`
  );
  const [styleName, setStyleName] = useState(initial?.styleName || '');
  const [buyerName, setBuyerName] = useState(initial?.buyerName || '');
  const [startSource, setStartSource] = useState<StartSource>(
    initial?.startSource || 'yarn'
  );
  const [fabricSpec, setFabricSpec] = useState(
    initial?.fabricSpec || '100% Combed Cotton · 180 GSM S/J'
  );
  const [color, setColor] = useState(initial?.color || '');
  const [sizeBreakdown, setSizeBreakdown] = useState(
    initial?.sizeBreakdown || 'S:800 · M:1700 · L:1700 · XL:800'
  );
  const [targetPieces, setTargetPieces] = useState(
    String(initial?.targetPieces ?? 5000)
  );
  const [cutPieces, setCutPieces] = useState(String(initial?.cutPieces ?? 0));
  const [bundleSize, setBundleSize] = useState(
    String(initial?.bundleSize ?? 10)
  );
  const [plannedMaterialKg, setPlannedMaterialKg] = useState(
    String(initial?.plannedMaterialKg ?? 1250)
  );
  const [budgetCostInr, setBudgetCostInr] = useState(
    String(initial?.budgetCostInr ?? 920000)
  );
  const [sellingPricePerPieceInr, setSellingPricePerPieceInr] = useState(
    String(initial?.sellingPricePerPieceInr ?? 255)
  );
  const [currentStageId, setCurrentStageId] = useState(
    initial?.currentStageId || ''
  );
  const [currentVendorId, setCurrentVendorId] = useState(
    initial?.currentVendorId || ''
  );
  const [priority, setPriority] = useState<LotPriority>(
    initial?.priority || 'normal'
  );
  const [status, setStatus] = useState<LotStatus>(
    initial?.status || 'in_progress'
  );
  const [startDate, setStartDate] = useState(initial?.startDate || today);
  const [dueDate, setDueDate] = useState(
    initial?.dueDate || addDaysIso(today, 14)
  );
  const [notes, setNotes] = useState(initial?.notes || '');

  useEffect(() => {
    if (!initial && activeStages.length > 0 && !currentStageId) {
      const preferred =
        startSource === 'yarn'
          ? activeStages.find((s) => s.code === 'YRN') || activeStages[0]
          : activeStages.find((s) => s.code === 'FAB' || s.code === 'CUT') ||
            activeStages[0];
      if (preferred) setCurrentStageId(preferred.id);
    }
  }, [initial, activeStages, currentStageId, startSource]);

  const handleStartSourceChange = (next: StartSource) => {
    setStartSource(next);
    if (!initial && activeStages.length > 0) {
      const preferred =
        next === 'yarn'
          ? activeStages.find((s) => s.code === 'YRN') || activeStages[0]
          : activeStages.find((s) => s.code === 'FAB' || s.code === 'CUT') ||
            activeStages[0];
      if (preferred) setCurrentStageId(preferred.id);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = lotCode.trim().replace(/[^A-Za-z0-9_-]/g, '-');
    if (!cleanedCode || !styleName.trim() || !buyerName.trim()) return;

    const chosenStage = activeStages.find((s) => s.id === currentStageId);
    const chosenVendor = vendors.find((v) => v.id === currentVendorId);
    const locType: LocationType = chosenVendor
      ? 'vendor'
      : chosenStage?.defaultLocationType || 'internal';
    const safeBundleSize = Math.min(1000, Math.max(1, Number(bundleSize) || 10));
    const existingCompleted = initial?.completedPieces ?? 0;
    const split = computeBundleSplit(existingCompleted, safeBundleSize);

    onSave(
      {
        lotCode: cleanedCode.slice(0, 40),
        styleName: styleName.trim().slice(0, 120),
        buyerName: buyerName.trim().slice(0, 100),
        startSource,
        fabricSpec: fabricSpec.trim().slice(0, 120),
        color: color.trim().slice(0, 60),
        sizeBreakdown: sizeBreakdown.trim().slice(0, 200),
        targetPieces: Math.max(0, Number(targetPieces) || 0),
        cutPieces: Math.max(0, Number(cutPieces) || 0),
        completedPieces: existingCompleted,
        rejectedPieces: initial?.rejectedPieces ?? 0,
        bundleSize: safeBundleSize,
        dispatchablePieces:
          initial?.dispatchablePieces ?? split.dispatchablePieces,
        loosePieces: initial?.loosePieces ?? split.loosePieces,
        plannedMaterialKg: Math.max(0, Number(plannedMaterialKg) || 0),
        actualMaterialKg: initial?.actualMaterialKg ?? 0,
        wastageKg: initial?.wastageKg ?? 0,
        budgetCostInr: Math.max(0, Number(budgetCostInr) || 0),
        actualCostInr: initial?.actualCostInr ?? 0,
        sellingPricePerPieceInr: Math.max(
          0,
          Number(sellingPricePerPieceInr) || 0
        ),
        currentStageId: chosenStage?.id || initial?.currentStageId || '',
        currentStageName:
          chosenStage?.name ||
          initial?.currentStageName ||
          (startSource === 'yarn' ? 'Yarn Store' : 'Fabric Store'),
        currentLocationType: locType,
        currentVendorId: chosenVendor?.id || '',
        currentVendorName: chosenVendor?.name || '',
        status: chosenVendor && status === 'in_progress' ? 'at_vendor' : status,
        priority,
        startDate,
        dueDate,
        notes: notes.trim().slice(0, 600),
      },
      initial?.id
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal-sheet" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">
            {initial ? `Edit ${initial.lotCode}` : 'New Production Lot'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label>Starting Point</label>
            <div className="segmented" style={{ width: '100%' }}>
              <button
                type="button"
                className={`segmented-btn ${startSource === 'yarn' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => handleStartSourceChange('yarn')}
              >
                Start From Yarn (Knit → Dye → Cut)
              </button>
              <button
                type="button"
                className={`segmented-btn ${startSource === 'fabric' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => handleStartSourceChange('fabric')}
              >
                Start From Fabric (Direct Cut)
              </button>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="lot-code">Lot / PO Code *</label>
              <input
                id="lot-code"
                required
                maxLength={40}
                value={lotCode}
                onChange={(e) => setLotCode(e.target.value)}
                placeholder="LOT-2625"
              />
            </div>
            <div className="field">
              <label htmlFor="lot-buyer">Buyer / Brand *</label>
              <input
                id="lot-buyer"
                required
                maxLength={100}
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="e.g. UrbanThread Retail"
              />
            </div>

            <div className="field full">
              <label htmlFor="lot-style">T-Shirt Style Name *</label>
              <input
                id="lot-style"
                required
                maxLength={120}
                value={styleName}
                onChange={(e) => setStyleName(e.target.value)}
                placeholder="e.g. 180 GSM Bio-Wash Crew Neck"
              />
            </div>

            <div className="field">
              <label htmlFor="lot-spec">Fabric / Yarn Spec</label>
              <input
                id="lot-spec"
                maxLength={120}
                value={fabricSpec}
                onChange={(e) => setFabricSpec(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="lot-color">Color / Shade</label>
              <input
                id="lot-color"
                maxLength={60}
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g. Jet Black / Navy"
              />
            </div>

            <div className="field">
              <label htmlFor="lot-target-pcs">Target Qty (pieces)</label>
              <input
                id="lot-target-pcs"
                type="number"
                min={0}
                value={targetPieces}
                onChange={(e) => setTargetPieces(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="lot-cut-pcs">Cut Pieces (if already cut)</label>
              <input
                id="lot-cut-pcs"
                type="number"
                min={0}
                value={cutPieces}
                onChange={(e) => setCutPieces(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="lot-bundle-size">Bundle Packing Size (pcs)</label>
              <input
                id="lot-bundle-size"
                type="number"
                min={1}
                max={1000}
                value={bundleSize}
                onChange={(e) => setBundleSize(e.target.value)}
              />
              <span className="field-hint">
                Default 10 pcs/bundle (leftovers auto-counted as Loose)
              </span>
            </div>
            <div className="field">
              <label htmlFor="lot-planned-kg">Planned Yarn/Fabric (kg)</label>
              <input
                id="lot-planned-kg"
                type="number"
                min={0}
                step="0.5"
                value={plannedMaterialKg}
                onChange={(e) => setPlannedMaterialKg(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="lot-budget">Budget Cost (INR ₹)</label>
              <input
                id="lot-budget"
                type="number"
                min={0}
                value={budgetCostInr}
                onChange={(e) => setBudgetCostInr(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="lot-sell-price">Selling Price / pc (INR ₹)</label>
              <input
                id="lot-sell-price"
                type="number"
                min={0}
                value={sellingPricePerPieceInr}
                onChange={(e) => setSellingPricePerPieceInr(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="lot-stage">Current Stage</label>
              <select
                id="lot-stage"
                value={currentStageId}
                onChange={(e) => setCurrentStageId(e.target.value)}
              >
                {activeStages.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.order}. {st.name} ({st.unit})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="lot-vendor">Outside Vendor (Optional)</label>
              <select
                id="lot-vendor"
                value={currentVendorId}
                onChange={(e) => setCurrentVendorId(e.target.value)}
              >
                <option value="">In-House Floor</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.specialty})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="lot-start">Start Date</label>
              <input
                id="lot-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="lot-due">Target Delivery Date</label>
              <input
                id="lot-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="lot-priority">Priority</label>
              <select
                id="lot-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as LotPriority)}
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="lot-status">Status</label>
              <select
                id="lot-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as LotStatus)}
              >
                <option value="planned">Planned</option>
                <option value="in_progress">In-House</option>
                <option value="at_vendor">At Outside Vendor</option>
                <option value="completed">Packed / Ready</option>
                <option value="dispatched">Dispatched</option>
                <option value="on_hold">On Hold</option>
              </select>
            </div>

            <div className="field full">
              <label htmlFor="lot-sizes">Size Ratio / Breakdown</label>
              <input
                id="lot-sizes"
                maxLength={200}
                value={sizeBreakdown}
                onChange={(e) => setSizeBreakdown(e.target.value)}
              />
            </div>

            <div className="field full">
              <label htmlFor="lot-notes">Notes</label>
              <textarea
                id="lot-notes"
                maxLength={600}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Shade notes, print specs, special packing instructions..."
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : initial ? 'Save Changes' : 'Create Lot'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------------- Movement / Challan Modal ---------------- */
interface MovementModalProps {
  preselectedLot?: ProductionLot | null;
  lots: ProductionLot[];
  stages: WorkflowStage[];
  vendors: Vendor[];
  saving: boolean;
  onClose: () => void;
  onSave: (
    payload: Omit<MovementRecord, 'id' | 'ownerId' | 'createdAt'>,
    targetLot?: ProductionLot
  ) => void;
}

export const MovementModal: React.FC<MovementModalProps> = ({
  preselectedLot,
  lots,
  stages,
  vendors,
  saving,
  onClose,
  onSave,
}) => {
  const today = todayIsoDate();
  const activeStages = stages
    .filter((s) => s.isActive)
    .sort((a, b) => a.order - b.order);

  const defaultLot = preselectedLot || lots[0] || null;
  const defaultStage =
    activeStages.find((s) => s.id === preselectedLot?.currentStageId) ||
    activeStages.find((s) => s.code === 'QCK' || s.code === 'PCK') ||
    activeStages[0];

  const [lotId, setLotId] = useState(defaultLot?.id || '');
  const [stageId, setStageId] = useState(defaultStage?.id || '');
  const [direction, setDirection] = useState<MovementDirection>(
    defaultStage?.defaultLocationType === 'vendor'
      ? 'outward_vendor'
      : 'internal_run'
  );
  const [vendorId, setVendorId] = useState('');
  const [challanNo, setChallanNo] = useState(
    `LOG-${Math.floor(26200 + Math.random() * 750)}`
  );
  const [unit, setUnit] = useState<TrackingUnit>(
    defaultStage?.unit || 'pieces'
  );
  const [readyOrQtyInput, setReadyOrQtyInput] = useState(
    String(
      defaultLot?.cutPieces || defaultLot?.targetPieces || 5000
    )
  );
  const [adasQty, setAdasQty] = useState('0');
  const [bundleSize, setBundleSize] = useState(
    String(defaultLot?.bundleSize || 10)
  );
  const [wastageQty, setWastageQty] = useState('0');
  const [ratePerUnitInr, setRatePerUnitInr] = useState('12');
  const [activityDate, setActivityDate] = useState(today);
  const [expectedReturnDate, setExpectedReturnDate] = useState(
    addDaysIso(today, 3)
  );
  const [notes, setNotes] = useState('');

  const selectedLot = useMemo(
    () => lots.find((l) => l.id === lotId) || null,
    [lots, lotId]
  );
  const selectedStage = useMemo(
    () => activeStages.find((s) => s.id === stageId) || null,
    [activeStages, stageId]
  );

  const postCuttingLocked = useMemo(
    () =>
      Boolean(selectedStage && isPostCuttingStage(selectedStage, activeStages)),
    [selectedStage, activeStages]
  );

  const effectiveUnit: TrackingUnit = postCuttingLocked ? 'pieces' : unit;

  const isFinishing =
    effectiveUnit === 'pieces' &&
    Boolean(selectedStage && isFinishingOrDispatchStage(selectedStage.name));
  const isCut =
    effectiveUnit === 'pieces' &&
    Boolean(selectedStage && isCuttingStage(selectedStage.name));

  // Auto-calculate full bundles + loose pieces for QC / Packing / Dispatch stages
  const safeBundleSize = Math.min(1000, Math.max(1, Number(bundleSize) || 10));
  const readyNum = Math.max(0, Number(readyOrQtyInput) || 0);
  const adasNum = Math.max(0, Number(adasQty) || 0);
  const bundleSplit = useMemo(
    () => computeBundleSplit(readyNum, safeBundleSize),
    [readyNum, safeBundleSize]
  );

  const handleLotChange = (nextLotId: string) => {
    setLotId(nextLotId);
    const nextLot = lots.find((l) => l.id === nextLotId);
    if (nextLot) {
      setBundleSize(String(nextLot.bundleSize || 10));
      const baseCount = nextLot.cutPieces || nextLot.targetPieces;
      if (effectiveUnit === 'pieces' && baseCount > 0) {
        setReadyOrQtyInput(String(Math.max(0, baseCount - adasNum)));
      }
    }
  };

  const handleStageChange = (nextStageId: string) => {
    setStageId(nextStageId);
    const st = activeStages.find((s) => s.id === nextStageId);
    if (st) {
      const nextUnit: TrackingUnit = isPostCuttingStage(st, activeStages)
        ? 'pieces'
        : st.unit;
      setUnit(nextUnit);
      if (st.defaultLocationType === 'vendor') {
        setDirection('outward_vendor');
        const matchedVendor = vendors.find((v) =>
          v.specialty.toLowerCase().includes(st.name.toLowerCase().split(' ')[0])
        );
        if (matchedVendor) {
          setVendorId(matchedVendor.id);
          setRatePerUnitInr(String(matchedVendor.rateInr));
          setExpectedReturnDate(
            addDaysIso(activityDate, matchedVendor.leadTimeDays)
          );
        }
      } else {
        setDirection('internal_run');
        setVendorId('');
      }
      if (nextUnit === 'pieces' && selectedLot) {
        const baseCount = selectedLot.cutPieces || selectedLot.targetPieces;
        if (isFinishingOrDispatchStage(st.name) && baseCount > 0) {
          setReadyOrQtyInput(String(Math.max(0, baseCount - adasNum)));
        } else if (baseCount > 0) {
          setReadyOrQtyInput(String(baseCount));
          setAdasQty('0');
        }
      }
    }
  };

  // When typing Adas pieces on QC/Packing/Dispatch, auto-update Ready pieces from Cut Pieces!
  const handleAdasChange = (val: string) => {
    setAdasQty(val);
    if (isFinishing && selectedLot) {
      const cutBase = selectedLot.cutPieces || selectedLot.targetPieces;
      if (cutBase > 0) {
        const nextAdas = Math.max(0, Number(val) || 0);
        setReadyOrQtyInput(String(Math.max(0, cutBase - nextAdas)));
      }
    }
  };

  const handleVendorChange = (nextVendorId: string) => {
    setVendorId(nextVendorId);
    const vn = vendors.find((v) => v.id === nextVendorId);
    if (vn) {
      setRatePerUnitInr(String(vn.rateInr));
      if (!postCuttingLocked) {
        setUnit(vn.rateUnit);
      }
      setExpectedReturnDate(addDaysIso(activityDate, vn.leadTimeDays));
    }
  };

  const effectiveQtyToSave = isFinishing
    ? bundleSplit.dispatchablePieces
    : readyNum;

  const totalCostInr = Math.round(
    effectiveQtyToSave * (Number(ratePerUnitInr) || 0)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lot = lots.find((l) => l.id === lotId);
    const st = activeStages.find((s) => s.id === stageId);
    const vn = vendors.find((v) => v.id === vendorId);
    if (!lot || !st) return;

    const isVendorMove = direction !== 'internal_run';
    const moveStatus: MovementStatus =
      direction === 'outward_vendor' ? 'open' : 'completed';

    const autoSummaryNote =
      !notes.trim() && isFinishing
        ? `${readyNum} ready (${adasNum} Adas) → ${bundleSplit.bundles} bundles × ${safeBundleSize} (${bundleSplit.dispatchablePieces} pcs) + ${bundleSplit.loosePieces} loose.`
        : notes.trim();

    onSave(
      {
        lotId: lot.id,
        lotCode: lot.lotCode,
        styleName: lot.styleName,
        stageId: st.id,
        stageName: st.name,
        locationType: isVendorMove ? 'vendor' : 'internal',
        vendorId: isVendorMove ? vn?.id || '' : '',
        vendorName: isVendorMove ? vn?.name || 'Outside Vendor' : '',
        direction,
        challanNo: challanNo.trim().slice(0, 40),
        unit: effectiveUnit,
        qtyProcessed: Math.max(0, effectiveQtyToSave),
        rejectedQty: effectiveUnit === 'pieces' ? adasNum : 0,
        looseQty: isFinishing ? bundleSplit.loosePieces : 0,
        bundleSize: safeBundleSize,
        wastageQty:
          effectiveUnit === 'kg' ? Math.max(0, Number(wastageQty) || 0) : 0,
        ratePerUnitInr: Math.max(0, Number(ratePerUnitInr) || 0),
        totalCostInr: Math.max(0, totalCostInr),
        status: moveStatus,
        activityDate,
        expectedReturnDate:
          direction === 'outward_vendor' ? expectedReturnDate : '',
        notes: autoSummaryNote.slice(0, 500),
      },
      lot
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal-sheet" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">Log Cut, QC / Adas, or Vendor Move</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label>Movement Type</label>
            <div className="segmented" style={{ width: '100%' }}>
              <button
                type="button"
                className={`segmented-btn ${
                  direction === 'internal_run' ? 'active' : ''
                }`}
                style={{ flex: 1 }}
                onClick={() => setDirection('internal_run')}
              >
                In-House Floor
              </button>
              <button
                type="button"
                className={`segmented-btn ${
                  direction === 'outward_vendor' ? 'active' : ''
                }`}
                style={{ flex: 1 }}
                onClick={() => setDirection('outward_vendor')}
              >
                Send to Vendor
              </button>
              <button
                type="button"
                className={`segmented-btn ${
                  direction === 'inward_vendor' ? 'active' : ''
                }`}
                style={{ flex: 1 }}
                onClick={() => setDirection('inward_vendor')}
              >
                Receive from Vendor
              </button>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="mv-lot">Production Lot *</label>
              <select
                id="mv-lot"
                required
                value={lotId}
                onChange={(e) => handleLotChange(e.target.value)}
              >
                {lots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.lotCode} · {l.styleName}
                  </option>
                ))}
              </select>
              {selectedLot && (
                <span className="field-hint mono">
                  Cut: {formatPieces(selectedLot.cutPieces || 0)} · Target:{' '}
                  {formatPieces(selectedLot.targetPieces)}
                </span>
              )}
            </div>

            <div className="field">
              <label htmlFor="mv-stage">Workflow Stage *</label>
              <select
                id="mv-stage"
                required
                value={stageId}
                onChange={(e) => handleStageChange(e.target.value)}
              >
                {activeStages.map((s) => {
                  const stageUnit = isPostCuttingStage(s, activeStages)
                    ? 'pcs'
                    : s.unit;
                  return (
                    <option key={s.id} value={s.id}>
                      {s.order}. {s.name} ({stageUnit})
                    </option>
                  );
                })}
              </select>
            </div>

            {direction !== 'internal_run' && (
              <div className="field full">
                <label htmlFor="mv-vendor">Outside Vendor *</label>
                <select
                  id="mv-vendor"
                  required
                  value={vendorId}
                  onChange={(e) => handleVendorChange(e.target.value)}
                >
                  <option value="">Select vendor...</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} — {v.specialty} ({formatInr(v.rateInr)}/{v.rateUnit})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field">
              <label htmlFor="mv-date">Activity Date *</label>
              <input
                id="mv-date"
                type="date"
                required
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="mv-challan">Challan / Slip No.</label>
              <input
                id="mv-challan"
                maxLength={40}
                value={challanNo}
                onChange={(e) => setChallanNo(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="mv-qty">
                {isCut
                  ? 'Pieces Got After Cutting *'
                  : isFinishing
                  ? 'Ready Pieces (Before Bundles) *'
                  : 'Quantity *'}
              </label>
              <input
                id="mv-qty"
                type="number"
                min={0}
                step={effectiveUnit === 'kg' ? '0.5' : '1'}
                required
                value={readyOrQtyInput}
                onChange={(e) => setReadyOrQtyInput(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="mv-unit">Unit</label>
              <select
                id="mv-unit"
                value={effectiveUnit}
                disabled={postCuttingLocked}
                onChange={(e) => setUnit(e.target.value as TrackingUnit)}
              >
                <option value="pieces">Pieces (pcs)</option>
                {!postCuttingLocked && (
                  <option value="kg">Kilograms (kg)</option>
                )}
              </select>
              {postCuttingLocked && (
                <span className="field-hint">
                  Cutting &amp; post-cutting stages always track in pieces (pcs)
                </span>
              )}
            </div>

            {effectiveUnit === 'pieces' ? (
              <>
                <div className="field">
                  <label htmlFor="mv-adas">Adas Pieces (QC Rejects)</label>
                  <input
                    id="mv-adas"
                    type="number"
                    min={0}
                    value={adasQty}
                    onChange={(e) => handleAdasChange(e.target.value)}
                  />
                  {isFinishing && selectedLot && (selectedLot.cutPieces || selectedLot.targetPieces) > 0 && (
                    <span className="field-hint">
                      Auto-subtracts from{' '}
                      {(selectedLot.cutPieces || selectedLot.targetPieces).toLocaleString('en-IN')}{' '}
                      cut pcs
                    </span>
                  )}
                </div>

                {isFinishing && (
                  <div className="field">
                    <label htmlFor="mv-bundle">Bundle Size (pcs/bundle)</label>
                    <input
                      id="mv-bundle"
                      type="number"
                      min={1}
                      max={1000}
                      value={bundleSize}
                      onChange={(e) => setBundleSize(e.target.value)}
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="field">
                <label htmlFor="mv-waste">Process Loss / Waste (kg)</label>
                <input
                  id="mv-waste"
                  type="number"
                  min={0}
                  step="0.5"
                  value={wastageQty}
                  onChange={(e) => setWastageQty(e.target.value)}
                />
              </div>
            )}

            {/* Live SDS Garments Bundle + Loose Auto-Calculation Preview */}
            {isFinishing && (
              <div className="field full">
                <div className="calc-preview">
                  <div>
                    <div className="lot-metric-label">Dispatchable Bundles</div>
                    <div
                      className="mono"
                      style={{
                        fontWeight: 800,
                        fontSize: '15px',
                        color: 'var(--status-green)',
                      }}
                    >
                      {formatPieces(bundleSplit.dispatchablePieces)}
                    </div>
                    <div className="field-hint">
                      {bundleSplit.bundles} bundles × {safeBundleSize} pcs
                    </div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Loose Pieces</div>
                    <div
                      className="mono"
                      style={{
                        fontWeight: 800,
                        fontSize: '15px',
                        color: 'var(--status-amber)',
                      }}
                    >
                      {formatPieces(bundleSplit.loosePieces)}
                    </div>
                    <div className="field-hint">Remainder &lt; {safeBundleSize} pcs</div>
                  </div>
                  <div>
                    <div className="lot-metric-label">Adas Pieces</div>
                    <div
                      className="mono"
                      style={{
                        fontWeight: 800,
                        fontSize: '15px',
                        color: 'var(--status-red)',
                      }}
                    >
                      {formatPieces(adasNum)}
                    </div>
                    <div className="field-hint">QC rejected</div>
                  </div>
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="mv-rate">Rate (INR ₹ / {effectiveUnit})</label>
              <input
                id="mv-rate"
                type="number"
                min={0}
                step="0.5"
                value={ratePerUnitInr}
                onChange={(e) => setRatePerUnitInr(e.target.value)}
              />
              <span className="field-hint mono">
                Total: {formatInr(totalCostInr)}
              </span>
            </div>

            {direction === 'outward_vendor' && (
              <div className="field">
                <label htmlFor="mv-return">Expected Return Date</label>
                <input
                  id="mv-return"
                  type="date"
                  value={expectedReturnDate}
                  onChange={(e) => setExpectedReturnDate(e.target.value)}
                />
              </div>
            )}

            <div className="field full">
              <label htmlFor="mv-notes">Notes / Quality Remarks</label>
              <textarea
                id="mv-notes"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remarks (auto-summarizes bundle & loose split if left blank)..."
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || lots.length === 0}
          >
            {saving ? 'Logging...' : 'Save Movement'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------------- Vendor Modal ---------------- */
interface VendorModalProps {
  initial?: Vendor | null;
  saving: boolean;
  onClose: () => void;
  onSave: (
    payload: Omit<Vendor, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => void;
}

export const VendorModal: React.FC<VendorModalProps> = ({
  initial,
  saving,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initial?.name || '');
  const [specialty, setSpecialty] = useState(initial?.specialty || 'Knitting');
  const [contactName, setContactName] = useState(initial?.contactName || '');
  const [phone, setPhone] = useState(initial?.phone || '');
  const [location, setLocation] = useState(initial?.location || '');
  const [rateInr, setRateInr] = useState(String(initial?.rateInr ?? 25));
  const [rateUnit, setRateUnit] = useState<TrackingUnit>(
    initial?.rateUnit || 'kg'
  );
  const [leadTimeDays, setLeadTimeDays] = useState(
    String(initial?.leadTimeDays ?? 3)
  );
  const [notes, setNotes] = useState(initial?.notes || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !specialty.trim()) return;
    onSave(
      {
        name: name.trim().slice(0, 120),
        specialty: specialty.trim().slice(0, 80),
        contactName: contactName.trim().slice(0, 80),
        phone: phone.trim().slice(0, 30),
        location: location.trim().slice(0, 120),
        rateInr: Math.max(0, Number(rateInr) || 0),
        rateUnit,
        leadTimeDays: Math.max(0, Number(leadTimeDays) || 0),
        isActive: initial?.isActive ?? true,
        notes: notes.trim().slice(0, 500),
      },
      initial?.id
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal-sheet" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">
            {initial ? 'Edit Vendor' : 'Add Outside Vendor'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="vn-name">Vendor / Mill Name *</label>
              <input
                id="vn-name"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sri Murugan Knitting Mills"
              />
            </div>
            <div className="field">
              <label htmlFor="vn-spec">Process / Specialty *</label>
              <input
                id="vn-spec"
                required
                maxLength={80}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="Knitting, Dyeing, Printing, Stitching..."
              />
            </div>
            <div className="field">
              <label htmlFor="vn-contact">Contact Person</label>
              <input
                id="vn-contact"
                maxLength={80}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="vn-phone">Phone (for 1-tap call)</label>
              <input
                id="vn-phone"
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
              />
            </div>
            <div className="field">
              <label htmlFor="vn-loc">Location / Area</label>
              <input
                id="vn-loc"
                maxLength={120}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="vn-rate">Standard Rate (INR ₹)</label>
              <input
                id="vn-rate"
                type="number"
                min={0}
                step="0.5"
                value={rateInr}
                onChange={(e) => setRateInr(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="vn-unit">Rate Unit</label>
              <select
                id="vn-unit"
                value={rateUnit}
                onChange={(e) => setRateUnit(e.target.value as TrackingUnit)}
              >
                <option value="kg">Per kg</option>
                <option value="pieces">Per piece</option>
              </select>
            </div>
            <div className="field full">
              <label htmlFor="vn-lead">Typical Turnaround (Days)</label>
              <input
                id="vn-lead"
                type="number"
                min={0}
                value={leadTimeDays}
                onChange={(e) => setLeadTimeDays(e.target.value)}
              />
            </div>
            <div className="field full">
              <label htmlFor="vn-notes">Notes</label>
              <textarea
                id="vn-notes"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Vendor'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------------- Material Modal ---------------- */
interface MaterialModalProps {
  initial?: MaterialItem | null;
  saving: boolean;
  onClose: () => void;
  onSave: (
    payload: Omit<MaterialItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => void;
}

export const MaterialModal: React.FC<MaterialModalProps> = ({
  initial,
  saving,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initial?.name || '');
  const [materialType, setMaterialType] = useState<MaterialType>(
    initial?.materialType || 'yarn'
  );
  const [color, setColor] = useState(initial?.color || 'Raw Ecru');
  const [gsmOrCount, setGsmOrCount] = useState(initial?.gsmOrCount || '30s Ne');
  const [stockKg, setStockKg] = useState(String(initial?.stockKg ?? 250));
  const [reorderLevelKg, setReorderLevelKg] = useState(
    String(initial?.reorderLevelKg ?? 100)
  );
  const [costPerKgInr, setCostPerKgInr] = useState(
    String(initial?.costPerKgInr ?? 270)
  );
  const [supplierName, setSupplierName] = useState(initial?.supplierName || '');
  const [notes, setNotes] = useState(initial?.notes || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(
      {
        name: name.trim().slice(0, 120),
        materialType,
        color: color.trim().slice(0, 60),
        gsmOrCount: gsmOrCount.trim().slice(0, 40),
        stockKg: Math.max(0, Number(stockKg) || 0),
        reorderLevelKg: Math.max(0, Number(reorderLevelKg) || 0),
        costPerKgInr: Math.max(0, Number(costPerKgInr) || 0),
        supplierName: supplierName.trim().slice(0, 120),
        notes: notes.trim().slice(0, 400),
      },
      initial?.id
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal-sheet" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">
            {initial ? 'Edit Material Stock' : 'Add Yarn / Fabric Item'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="mt-name">Material Name *</label>
              <input
                id="mt-name"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 30s Combed Cotton Yarn or 180 GSM Single Jersey"
              />
            </div>
            <div className="field">
              <label htmlFor="mt-type">Category</label>
              <select
                id="mt-type"
                value={materialType}
                onChange={(e) =>
                  setMaterialType(e.target.value as MaterialType)
                }
              >
                <option value="yarn">Raw Yarn</option>
                <option value="grey_fabric">Grey Knitted Fabric</option>
                <option value="dyed_fabric">Ready Dyed Fabric</option>
                <option value="trim">Rib / Collar / Trim</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="mt-spec">Yarn Count / Fabric GSM</label>
              <input
                id="mt-spec"
                maxLength={40}
                value={gsmOrCount}
                onChange={(e) => setGsmOrCount(e.target.value)}
                placeholder="30s Ne or 180 GSM"
              />
            </div>
            <div className="field">
              <label htmlFor="mt-color">Color / Shade</label>
              <input
                id="mt-color"
                maxLength={60}
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="mt-supplier">Supplier</label>
              <input
                id="mt-supplier"
                maxLength={120}
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="mt-stock">Available Stock (kg)</label>
              <input
                id="mt-stock"
                type="number"
                min={0}
                step="0.5"
                value={stockKg}
                onChange={(e) => setStockKg(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="mt-reorder">Low-Stock Alert (kg)</label>
              <input
                id="mt-reorder"
                type="number"
                min={0}
                step="0.5"
                value={reorderLevelKg}
                onChange={(e) => setReorderLevelKg(e.target.value)}
              />
            </div>
            <div className="field full">
              <label htmlFor="mt-cost">Cost per kg (INR ₹)</label>
              <input
                id="mt-cost"
                type="number"
                min={0}
                step="1"
                value={costPerKgInr}
                onChange={(e) => setCostPerKgInr(e.target.value)}
              />
            </div>
            <div className="field full">
              <label htmlFor="mt-notes">Notes</label>
              <textarea
                id="mt-notes"
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Material'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------------- Workflow Stage Modal ---------------- */
interface StageModalProps {
  initial?: WorkflowStage | null;
  nextOrder: number;
  saving: boolean;
  onClose: () => void;
  onSave: (
    payload: Omit<WorkflowStage, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => void;
}

export const StageModal: React.FC<StageModalProps> = ({
  initial,
  nextOrder,
  saving,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initial?.name || '');
  const [code, setCode] = useState(initial?.code || '');
  const [category, setCategory] = useState<StageCategory>(
    initial?.category || 'production'
  );
  const [defaultLocationType, setDefaultLocationType] = useState<LocationType>(
    initial?.defaultLocationType || 'internal'
  );
  const [unit, setUnit] = useState<TrackingUnit>(initial?.unit || 'pieces');
  const [expectedLossPct, setExpectedLossPct] = useState(
    String(initial?.expectedLossPct ?? 1.5)
  );

  const requiresPieces = isPostCuttingStage({
    name,
    code,
    order: initial?.order ?? nextOrder,
    category,
  });
  const effectiveStageUnit: TrackingUnit = requiresPieces ? 'pieces' : unit;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = (code || name.slice(0, 3))
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 12);
    if (!name.trim() || !cleanedCode) return;

    onSave(
      {
        name: name.trim().slice(0, 80),
        code: cleanedCode,
        order: initial?.order ?? nextOrder,
        category,
        defaultLocationType,
        unit: effectiveStageUnit,
        expectedLossPct: Math.min(50, Math.max(0, Number(expectedLossPct) || 0)),
        isActive: initial?.isActive ?? true,
      },
      initial?.id
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal-sheet" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">
            {initial ? `Edit Stage: ${initial.name}` : 'Add Workflow Stage'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="st-name">Stage Name *</label>
              <input
                id="st-name"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Heat Press / Label Attach"
              />
            </div>
            <div className="field">
              <label htmlFor="st-code">Short Code *</label>
              <input
                id="st-code"
                required
                maxLength={12}
                value={code}
                onChange={(e) =>
                  setCode(
                    e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                  )
                }
                placeholder="e.g. LBL"
              />
            </div>
            <div className="field">
              <label htmlFor="st-loc">Default Performed By</label>
              <select
                id="st-loc"
                value={defaultLocationType}
                onChange={(e) =>
                  setDefaultLocationType(e.target.value as LocationType)
                }
              >
                <option value="internal">In-House Department</option>
                <option value="vendor">Outside Vendor</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="st-unit">Tracking Unit</label>
              <select
                id="st-unit"
                value={effectiveStageUnit}
                disabled={requiresPieces}
                onChange={(e) => setUnit(e.target.value as TrackingUnit)}
              >
                {!requiresPieces && <option value="kg">Kilograms (kg)</option>}
                <option value="pieces">Pieces (pcs)</option>
              </select>
              {requiresPieces && (
                <span className="field-hint">
                  Cutting &amp; downstream stages always track in pieces
                </span>
              )}
            </div>
            <div className="field">
              <label htmlFor="st-cat">Stage Category</label>
              <select
                id="st-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as StageCategory)}
              >
                <option value="material">Material Store</option>
                <option value="fabric_prep">Fabric Prep (Knit/Dye)</option>
                <option value="production">Core Production (Cut/Stitch)</option>
                <option value="value_add">Value Add (Print/Wash)</option>
                <option value="finishing">Finishing &amp; QC</option>
                <option value="dispatch">Dispatch</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="st-loss">Expected Normal Loss (%)</label>
              <input
                id="st-loss"
                type="number"
                min={0}
                max={50}
                step="0.5"
                value={expectedLossPct}
                onChange={(e) => setExpectedLossPct(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Stage'}
          </button>
        </div>
      </form>
    </div>
  );
};
