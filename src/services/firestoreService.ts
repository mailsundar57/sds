import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  buildPreviewDataset,
  DEFAULT_STAGES,
} from '../config/defaultWorkflow';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { computeBundleSplit } from '../lib/format';
import {
  isCuttingStage,
  isFinishingOrDispatchStage,
} from './analyticsService';
import type {
  MaterialItem,
  MovementRecord,
  ProductionLot,
  Vendor,
  WorkflowStage,
} from '../types/domain';

function normalizeLot(id: string, raw: Partial<ProductionLot>): ProductionLot {
  const bundleSize = Math.max(1, Number(raw.bundleSize) || 10);
  const completedPieces = Number(raw.completedPieces) || 0;
  const fallbackSplit = computeBundleSplit(completedPieces, bundleSize);
  return {
    id,
    ownerId: raw.ownerId || '',
    lotCode: raw.lotCode || '',
    styleName: raw.styleName || '',
    buyerName: raw.buyerName || '',
    startSource: raw.startSource || 'yarn',
    fabricSpec: raw.fabricSpec || '',
    color: raw.color || '',
    sizeBreakdown: raw.sizeBreakdown || '',
    targetPieces: Number(raw.targetPieces) || 0,
    cutPieces: Number(raw.cutPieces) || 0,
    completedPieces,
    rejectedPieces: Number(raw.rejectedPieces) || 0,
    bundleSize,
    dispatchablePieces:
      raw.dispatchablePieces != null
        ? Number(raw.dispatchablePieces)
        : fallbackSplit.dispatchablePieces,
    loosePieces:
      raw.loosePieces != null
        ? Number(raw.loosePieces)
        : fallbackSplit.loosePieces,
    plannedMaterialKg: Number(raw.plannedMaterialKg) || 0,
    actualMaterialKg: Number(raw.actualMaterialKg) || 0,
    wastageKg: Number(raw.wastageKg) || 0,
    budgetCostInr: Number(raw.budgetCostInr) || 0,
    actualCostInr: Number(raw.actualCostInr) || 0,
    sellingPricePerPieceInr: Number(raw.sellingPricePerPieceInr) || 0,
    currentStageId: raw.currentStageId || '',
    currentStageName: raw.currentStageName || '',
    currentLocationType: raw.currentLocationType || 'internal',
    currentVendorId: raw.currentVendorId || '',
    currentVendorName: raw.currentVendorName || '',
    status: raw.status || 'in_progress',
    priority: raw.priority || 'normal',
    startDate: raw.startDate || '',
    dueDate: raw.dueDate || '',
    notes: raw.notes || '',
    createdAt: raw.createdAt || '',
    updatedAt: raw.updatedAt || '',
  };
}

function normalizeMovement(
  id: string,
  raw: Partial<MovementRecord>
): MovementRecord {
  return {
    id,
    ownerId: raw.ownerId || '',
    lotId: raw.lotId || '',
    lotCode: raw.lotCode || '',
    styleName: raw.styleName || '',
    stageId: raw.stageId || '',
    stageName: raw.stageName || '',
    locationType: raw.locationType || 'internal',
    vendorId: raw.vendorId || '',
    vendorName: raw.vendorName || '',
    direction: raw.direction || 'internal_run',
    challanNo: raw.challanNo || '',
    unit: raw.unit || 'pieces',
    qtyProcessed: Number(raw.qtyProcessed) || 0,
    rejectedQty: Number(raw.rejectedQty) || 0,
    looseQty: Number(raw.looseQty) || 0,
    bundleSize: Math.max(1, Number(raw.bundleSize) || 10),
    wastageQty: Number(raw.wastageQty) || 0,
    ratePerUnitInr: Number(raw.ratePerUnitInr) || 0,
    totalCostInr: Number(raw.totalCostInr) || 0,
    status: raw.status || 'completed',
    activityDate: raw.activityDate || '',
    expectedReturnDate: raw.expectedReturnDate || '',
    notes: raw.notes || '',
    createdAt: raw.createdAt || '',
  };
}

export function subscribeFactoryData(
  ownerId: string,
  callbacks: {
    onStages: (items: WorkflowStage[]) => void;
    onVendors: (items: Vendor[]) => void;
    onMaterials: (items: MaterialItem[]) => void;
    onLots: (items: ProductionLot[]) => void;
    onMovements: (items: MovementRecord[]) => void;
    onError: (err: Error) => void;
  }
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const watch = <T extends { id: string }>(
    colName: string,
    setter: (rows: T[]) => void,
    mapDoc: (id: string, data: Record<string, unknown>) => T,
    sortFn?: (a: T, b: T) => number
  ) => {
    const q = query(collection(db, colName), where('ownerId', '==', ownerId));
    const u = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) =>
          mapDoc(d.id, d.data() as Record<string, unknown>)
        );
        if (sortFn) list.sort(sortFn);
        setter(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, colName);
        } catch (wrapped) {
          callbacks.onError(
            wrapped instanceof Error ? wrapped : new Error(String(wrapped))
          );
        }
      }
    );
    unsubs.push(u);
  };

  watch<WorkflowStage>(
    'stages',
    callbacks.onStages,
    (id, d) => ({ id, ...(d as Omit<WorkflowStage, 'id'>) }),
    (a, b) => a.order - b.order
  );
  watch<Vendor>(
    'vendors',
    callbacks.onVendors,
    (id, d) => ({ id, ...(d as Omit<Vendor, 'id'>) }),
    (a, b) => a.name.localeCompare(b.name)
  );
  watch<MaterialItem>(
    'materials',
    callbacks.onMaterials,
    (id, d) => ({ id, ...(d as Omit<MaterialItem, 'id'>) }),
    (a, b) => a.name.localeCompare(b.name)
  );
  watch<ProductionLot>(
    'lots',
    callbacks.onLots,
    (id, d) => normalizeLot(id, d as Partial<ProductionLot>),
    (a, b) => b.updatedAt.localeCompare(a.updatedAt)
  );
  watch<MovementRecord>(
    'movements',
    callbacks.onMovements,
    (id, d) => normalizeMovement(id, d as Partial<MovementRecord>),
    (a, b) =>
      b.activityDate.localeCompare(a.activityDate) ||
      b.createdAt.localeCompare(a.createdAt)
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export async function seedDefaultStagesOnly(ownerId: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    DEFAULT_STAGES.forEach((stage) => {
      const ref = doc(collection(db, 'stages'));
      batch.set(ref, {
        ...stage,
        ownerId,
        createdAt: now,
        updatedAt: now,
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'stages');
  }
}

export async function seedFullSampleFactory(ownerId: string): Promise<void> {
  const sample = buildPreviewDataset(ownerId);
  const now = new Date().toISOString();

  try {
    const baseBatch = writeBatch(db);
    const stageIdMap = new Map<string, string>();
    const vendorIdMap = new Map<string, string>();
    const lotIdMap = new Map<string, string>();

    sample.stages.forEach((st) => {
      const ref = doc(collection(db, 'stages'));
      stageIdMap.set(st.id, ref.id);
      const { id: _id, ...payload } = st;
      baseBatch.set(ref, { ...payload, ownerId, createdAt: now, updatedAt: now });
    });

    sample.vendors.forEach((vn) => {
      const ref = doc(collection(db, 'vendors'));
      vendorIdMap.set(vn.id, ref.id);
      const { id: _id, ...payload } = vn;
      baseBatch.set(ref, { ...payload, ownerId, createdAt: now, updatedAt: now });
    });

    sample.materials.forEach((mt) => {
      const ref = doc(collection(db, 'materials'));
      const { id: _id, ...payload } = mt;
      baseBatch.set(ref, { ...payload, ownerId, createdAt: now, updatedAt: now });
    });

    sample.lots.forEach((lt) => {
      const ref = doc(collection(db, 'lots'));
      lotIdMap.set(lt.id, ref.id);
      const { id: _id, ...payload } = lt;
      baseBatch.set(ref, {
        ...payload,
        ownerId,
        currentStageId: stageIdMap.get(lt.currentStageId) || '',
        currentVendorId: lt.currentVendorId
          ? vendorIdMap.get(lt.currentVendorId) || ''
          : '',
        createdAt: now,
        updatedAt: now,
      });
    });

    await baseBatch.commit();

    const chunkSize = 8;
    for (let i = 0; i < sample.movements.length; i += chunkSize) {
      const moveBatch = writeBatch(db);
      const slice = sample.movements.slice(i, i + chunkSize);
      slice.forEach((mv) => {
        const ref = doc(collection(db, 'movements'));
        const { id: _id, ...payload } = mv;
        moveBatch.set(ref, {
          ...payload,
          ownerId,
          lotId: lotIdMap.get(mv.lotId) || '',
          stageId: stageIdMap.get(mv.stageId) || '',
          vendorId: mv.vendorId ? vendorIdMap.get(mv.vendorId) || '' : '',
          createdAt: now,
        });
      });
      await moveBatch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch-seed');
  }
}

export async function createStage(
  ownerId: string,
  data: Omit<WorkflowStage, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const now = new Date().toISOString();
  try {
    const ref = await addDoc(collection(db, 'stages'), {
      ...data,
      ownerId,
      createdAt: now,
      updatedAt: now,
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'stages');
  }
}

export async function updateStage(
  id: string,
  data: Partial<Omit<WorkflowStage, 'id' | 'ownerId' | 'createdAt'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'stages', id), {
      ...data,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `stages/${id}`);
  }
}

export async function deleteStage(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stages', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `stages/${id}`);
  }
}

export async function createVendor(
  ownerId: string,
  data: Omit<Vendor, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const now = new Date().toISOString();
  try {
    const ref = await addDoc(collection(db, 'vendors'), {
      ...data,
      ownerId,
      createdAt: now,
      updatedAt: now,
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'vendors');
  }
}

export async function updateVendor(
  id: string,
  data: Partial<Omit<Vendor, 'id' | 'ownerId' | 'createdAt'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'vendors', id), {
      ...data,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `vendors/${id}`);
  }
}

export async function deleteVendor(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'vendors', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `vendors/${id}`);
  }
}

export async function createMaterial(
  ownerId: string,
  data: Omit<MaterialItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const now = new Date().toISOString();
  try {
    const ref = await addDoc(collection(db, 'materials'), {
      ...data,
      ownerId,
      createdAt: now,
      updatedAt: now,
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'materials');
  }
}

export async function updateMaterial(
  id: string,
  data: Partial<Omit<MaterialItem, 'id' | 'ownerId' | 'createdAt'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'materials', id), {
      ...data,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `materials/${id}`);
  }
}

export async function deleteMaterial(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'materials', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `materials/${id}`);
  }
}

export async function createLot(
  ownerId: string,
  data: Omit<ProductionLot, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const now = new Date().toISOString();
  try {
    const ref = await addDoc(collection(db, 'lots'), {
      ...data,
      ownerId,
      createdAt: now,
      updatedAt: now,
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'lots');
  }
}

export async function updateLot(
  id: string,
  data: Partial<Omit<ProductionLot, 'id' | 'ownerId' | 'createdAt'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'lots', id), {
      ...data,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `lots/${id}`);
  }
}

export async function deleteLot(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lots', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `lots/${id}`);
  }
}

export async function logMovementAndSyncLot(
  ownerId: string,
  movement: Omit<MovementRecord, 'id' | 'ownerId' | 'createdAt'>,
  targetLot?: ProductionLot
): Promise<string> {
  const now = new Date().toISOString();
  try {
    const moveRef = await addDoc(collection(db, 'movements'), {
      ...movement,
      ownerId,
      createdAt: now,
    });

    if (targetLot) {
      const isDispatch = movement.stageName.toLowerCase().includes('dispatch');
      const isCut = isCuttingStage(movement.stageName);
      const isFinish = isFinishingOrDispatchStage(movement.stageName);
      const bundleSize = Math.max(
        1,
        movement.bundleSize || targetLot.bundleSize || 10
      );

      let nextCutPieces = targetLot.cutPieces || 0;
      let nextCompletedPieces = targetLot.completedPieces || 0;
      let nextDispatchablePieces = targetLot.dispatchablePieces || 0;
      let nextLoosePieces = targetLot.loosePieces || 0;
      const nextRejectedPieces =
        (targetLot.rejectedPieces || 0) +
        (movement.unit === 'pieces' ? movement.rejectedQty || 0 : 0);

      if (movement.unit === 'pieces' && isCut) {
        nextCutPieces = Math.max(nextCutPieces, movement.qtyProcessed);
      }

      if (movement.unit === 'pieces' && isFinish) {
        const readyTotal = movement.qtyProcessed + (movement.looseQty || 0);
        const split = computeBundleSplit(readyTotal, bundleSize);
        nextCompletedPieces = Math.max(nextCompletedPieces, readyTotal);
        nextDispatchablePieces =
          movement.looseQty > 0
            ? movement.qtyProcessed
            : split.dispatchablePieces;
        nextLoosePieces =
          movement.looseQty > 0 ? movement.looseQty : split.loosePieces;
      }

      const nextStatus: ProductionLot['status'] = isDispatch
        ? 'dispatched'
        : movement.direction === 'outward_vendor' && movement.status === 'open'
        ? 'at_vendor'
        : isFinish &&
          movement.unit === 'pieces' &&
          nextCompletedPieces >=
            Math.max(1, nextCutPieces || targetLot.targetPieces) * 0.9
        ? 'completed'
        : 'in_progress';

      const addedMaterialKg =
        movement.unit === 'kg' && movement.direction !== 'outward_vendor'
          ? movement.qtyProcessed
          : 0;

      await updateDoc(doc(db, 'lots', targetLot.id), {
        currentStageId: movement.stageId,
        currentStageName: movement.stageName,
        currentLocationType: movement.locationType,
        currentVendorId:
          movement.locationType === 'vendor' ? movement.vendorId : '',
        currentVendorName:
          movement.locationType === 'vendor' ? movement.vendorName : '',
        status: nextStatus,
        cutPieces: nextCutPieces,
        completedPieces: nextCompletedPieces,
        rejectedPieces: nextRejectedPieces,
        bundleSize,
        dispatchablePieces: nextDispatchablePieces,
        loosePieces: nextLoosePieces,
        actualCostInr: Math.max(0, targetLot.actualCostInr + movement.totalCostInr),
        wastageKg:
          targetLot.wastageKg +
          (movement.unit === 'kg' ? movement.wastageQty : 0),
        actualMaterialKg:
          targetLot.actualMaterialKg === 0 && addedMaterialKg > 0
            ? addedMaterialKg
            : Math.max(targetLot.actualMaterialKg, addedMaterialKg),
        updatedAt: now,
      });
    }

    return moveRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'movements');
  }
}

export async function completeVendorChallan(
  movementId: string,
  lot?: ProductionLot
): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'movements', movementId), {
      status: 'completed',
    });
    if (lot && lot.status === 'at_vendor') {
      await updateDoc(doc(db, 'lots', lot.id), {
        status: 'in_progress',
        currentLocationType: 'internal',
        currentVendorId: '',
        currentVendorName: '',
        updatedAt: now,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `movements/${movementId}`);
  }
}

export async function deleteMovement(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'movements', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `movements/${id}`);
  }
}
