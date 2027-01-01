import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Query,
  type Unsubscribe,
} from 'firebase/firestore';
import { buildSdsSampleDataset } from '../config/sdsSampleData';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { computeBundleSplit } from '../lib/format';
import {
  MANAGER_EMAIL,
  type CatalogBatch,
  type EffectivePermissions,
  type FabricRoll,
  type FactoryUnit,
  type ProductionLot,
  type StaffAccess,
  type Vendor,
  type VendorJob,
  type VendorProcessType,
} from '../types/domain';

export function resolvePermissions(
  email: string | null | undefined,
  staffDoc: StaffAccess | null
): EffectivePermissions {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) {
    return {
      isManager: false,
      isAuthorized: false,
      displayName: 'Guest',
      email: '',
      unitScope: 'All Units',
      canDashboard: false,
      canFabric: false,
      canCutting: false,
      canVendorOps: false,
      canQcPacking: false,
      canVendorLedger: false,
      canManageTeam: false,
      canManageVendors: false,
      canViewCosts: false,
    };
  }

  if (normalized === MANAGER_EMAIL) {
    return {
      isManager: true,
      isAuthorized: true,
      displayName: 'Manager (Admin)',
      email: normalized,
      unitScope: 'All Units',
      canDashboard: true,
      canFabric: true,
      canCutting: true,
      canVendorOps: true,
      canQcPacking: true,
      canVendorLedger: true,
      canManageTeam: true,
      canManageVendors: true,
      canViewCosts: true,
    };
  }

  if (staffDoc && staffDoc.isActive) {
    if (staffDoc.isManager) {
      return {
        isManager: true,
        isAuthorized: true,
        displayName: staffDoc.displayName || 'Manager (Admin)',
        email: normalized,
        unitScope: 'All Units',
        canDashboard: true,
        canFabric: true,
        canCutting: true,
        canVendorOps: true,
        canQcPacking: true,
        canVendorLedger: true,
        canManageTeam: true,
        canManageVendors: true,
        canViewCosts: true,
      };
    }

    const canManageVendors = Boolean(staffDoc.canManageVendors);
    const anySection =
      staffDoc.canFabric ||
      staffDoc.canCutting ||
      staffDoc.canVendorOps ||
      staffDoc.canQcPacking ||
      canManageVendors;
    return {
      isManager: false,
      isAuthorized: anySection,
      displayName: staffDoc.displayName || normalized,
      email: normalized,
      unitScope: staffDoc.unitScope || 'All Units',
      canDashboard: false,
      canFabric: staffDoc.canFabric,
      canCutting: staffDoc.canCutting,
      canVendorOps: staffDoc.canVendorOps,
      canQcPacking: staffDoc.canQcPacking,
      canVendorLedger: false,
      canManageTeam: false,
      canManageVendors,
      canViewCosts: staffDoc.canViewCosts,
    };
  }

  return {
    isManager: false,
    isAuthorized: false,
    displayName: normalized,
    email: normalized,
    unitScope: 'All Units',
    canDashboard: false,
    canFabric: false,
    canCutting: false,
    canVendorOps: false,
    canQcPacking: false,
    canVendorLedger: false,
    canManageTeam: false,
    canManageVendors: false,
    canViewCosts: false,
  };
}

export async function fetchOwnStaffAccess(
  email: string
): Promise<StaffAccess | null> {
  const key = email.trim().toLowerCase();
  if (!key || key === MANAGER_EMAIL) return null;
  try {
    const snap = await getDoc(doc(db, 'staff_access', key));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<StaffAccess, 'id'>) };
  } catch (err) {
    // Non-authorized user or missing doc: return null cleanly
    console.warn('Staff access lookup:', err);
    return null;
  }
}

export function subscribeAuthorizedCollections(
  perms: EffectivePermissions,
  callbacks: {
    onFabricRolls: (items: FabricRoll[]) => void;
    onCatalogBatches: (items: CatalogBatch[]) => void;
    onLots: (items: ProductionLot[]) => void;
    onVendorJobs: (items: VendorJob[]) => void;
    onVendors: (items: Vendor[]) => void;
    onStaffAccess: (items: StaffAccess[]) => void;
    onError: (err: Error) => void;
  }
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  const restrictedUnit =
    !perms.isManager && perms.unitScope !== 'All Units'
      ? perms.unitScope
      : null;

  const watch = <T extends { id: string }>(
    colName: string,
    setter: (rows: T[]) => void,
    sortFn?: (a: T, b: T) => number,
    unitField?: 'unit' | 'cuttingUnit'
  ) => {
    const baseRef = collection(db, colName);
    const targetQuery: Query =
      restrictedUnit && unitField
        ? query(baseRef, where(unitField, '==', restrictedUnit))
        : baseRef;

    const u = onSnapshot(
      targetQuery,
      (snap) => {
        const list = snap.docs.map(
          (d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T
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

  if (perms.isManager || perms.canFabric || perms.canCutting) {
    watch<FabricRoll>(
      'fabric_rolls',
      callbacks.onFabricRolls,
      (a, b) =>
        b.receivedDate.localeCompare(a.receivedDate) ||
        a.fabricSerialNo.localeCompare(b.fabricSerialNo),
      'unit'
    );
  }

  if (
    perms.isManager ||
    perms.canCutting ||
    perms.canVendorOps ||
    perms.canQcPacking
  ) {
    watch<CatalogBatch>(
      'catalog_batches',
      callbacks.onCatalogBatches,
      (a, b) => b.startLotNo - a.startLotNo,
      'cuttingUnit'
    );
    watch<ProductionLot>(
      'lots',
      callbacks.onLots,
      (a, b) => b.lotNumber - a.lotNumber,
      'cuttingUnit'
    );
  }

  if (perms.isManager || perms.canVendorOps || perms.canQcPacking) {
    watch<VendorJob>('vendor_jobs', callbacks.onVendorJobs, (a, b) =>
      b.dateGiven.localeCompare(a.dateGiven) || b.sequence - a.sequence
    );
  }

  if (
    perms.isManager ||
    perms.canFabric ||
    perms.canVendorOps ||
    perms.canManageVendors
  ) {
    watch<Vendor>('vendors', callbacks.onVendors, (a, b) =>
      a.name.localeCompare(b.name)
    );
  }

  if (perms.isManager) {
    watch<StaffAccess>('staff_access', callbacks.onStaffAccess, (a, b) =>
      a.email.localeCompare(b.email)
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

/* ---------------- Image Compression for Free Starter Tier DC Photos ---------------- */
export async function compressImageToDataUrl(
  file: File,
  maxWidth = 960,
  quality = 0.65
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 440000) {
          resolve(canvas.toDataURL('image/jpeg', 0.45));
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = () => reject(new Error('Could not read photo file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to load file'));
    reader.readAsDataURL(file);
  });
}

/* ---------------- Seed Sample Data (Manager Only) ---------------- */
export async function seedSdsSampleWorkspace(managerEmail: string): Promise<void> {
  const sample = buildSdsSampleDataset(managerEmail);
  try {
    const batch1 = writeBatch(db);
    sample.vendors.forEach((v) => {
      const { id, ...data } = v;
      batch1.set(doc(db, 'vendors', id), data);
    });
    sample.fabricRolls.forEach((f) => {
      const { id, ...data } = f;
      batch1.set(doc(db, 'fabric_rolls', id), data);
    });
    sample.catalogBatches.forEach((c) => {
      const { id, ...data } = c;
      batch1.set(doc(db, 'catalog_batches', id), data);
    });
    await batch1.commit();

    const batch2 = writeBatch(db);
    sample.lots.forEach((l) => {
      const { id, ...data } = l;
      batch2.set(doc(db, 'lots', id), data);
    });
    await batch2.commit();

    const batch3 = writeBatch(db);
    sample.vendorJobs.forEach((j) => {
      const { id, ...data } = j;
      batch3.set(doc(db, 'vendor_jobs', id), data);
    });
    await batch3.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'sds-seed');
  }
}

/* ---------------- Stage 1: Fabric Godown ---------------- */
export async function createFabricRoll(
  data: Omit<FabricRoll, 'id' | 'createdAt' | 'updatedAt'>,
  photoDataUrl?: string
): Promise<string> {
  const now = new Date().toISOString();
  try {
    const ref = await addDoc(collection(db, 'fabric_rolls'), {
      ...data,
      hasPhoto: Boolean(photoDataUrl),
      createdAt: now,
      updatedAt: now,
    });
    if (photoDataUrl) {
      await setDoc(doc(db, 'fabric_photos', ref.id), {
        fabricRollId: ref.id,
        dataUrl: photoDataUrl,
        uploadedByEmail: data.receivedByEmail,
        createdAt: now,
      });
    }
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'fabric_rolls');
  }
}

export async function createFabricRollBatch(
  rollsData: Omit<FabricRoll, 'id' | 'createdAt' | 'updatedAt'>[],
  photoDataUrl?: string
): Promise<string[]> {
  if (rollsData.length === 0) return [];
  const now = new Date().toISOString();
  const hasPhoto = Boolean(photoDataUrl);
  try {
    const batch = writeBatch(db);
    const createdIds: string[] = [];

    rollsData.forEach((item) => {
      const ref = doc(collection(db, 'fabric_rolls'));
      createdIds.push(ref.id);
      batch.set(ref, {
        ...item,
        hasPhoto,
        createdAt: now,
        updatedAt: now,
      });
    });

    await batch.commit();

    if (photoDataUrl && createdIds.length > 0) {
      const photoBatch = writeBatch(db);
      const uploader = rollsData[0].receivedByEmail;
      createdIds.forEach((rollId) => {
        photoBatch.set(doc(db, 'fabric_photos', rollId), {
          fabricRollId: rollId,
          dataUrl: photoDataUrl,
          uploadedByEmail: uploader,
          createdAt: now,
        });
      });
      await photoBatch.commit();
    }

    return createdIds;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'fabric_rolls');
  }
}

export async function getFabricPhoto(fabricRollId: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, 'fabric_photos', fabricRollId));
    if (!snap.exists()) return null;
    return String(snap.data().dataUrl || '');
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `fabric_photos/${fabricRollId}`);
  }
}

export async function deleteFabricRoll(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'fabric_rolls', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `fabric_rolls/${id}`);
  }
}

/* ---------------- Stage 2: Cutting & Catalog Batch Creation ---------------- */
export interface CuttingColorEntry {
  fabricRoll: FabricRoll;
  issuedKg: number;
  sizeS: number;
  sizeM: number;
  sizeL: number;
  sizeXL: number;
  sizeXXL: number;
}

export async function createCatalogBatchWithLots(params: {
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
}): Promise<string> {
  const now = new Date().toISOString();
  const {
    startLotNo,
    styleName,
    buyerName,
    cuttingUnit,
    packSize,
    startDate,
    dueDate,
    notes,
    createdByEmail,
    colorEntries,
  } = params;

  const endLotNo = startLotNo + colorEntries.length - 1;
  const catalogRange =
    colorEntries.length > 1 ? `${startLotNo}-${endLotNo}` : String(startLotNo);
  const firstRoll = colorEntries[0]?.fabricRoll;
  const totalIssuedKg = colorEntries.reduce((s, e) => s + e.issuedKg, 0);

  try {
    const batch = writeBatch(db);
    const catalogRef = doc(collection(db, 'catalog_batches'));

    batch.set(catalogRef, {
      catalogRange,
      startLotNo,
      endLotNo,
      styleName: styleName.trim().slice(0, 120),
      buyerName: buyerName.trim().slice(0, 100),
      fabricType: firstRoll?.fabricType || 'Cotton Single Jersey',
      gsm: firstRoll?.gsm || '180 GSM',
      cuttingUnit,
      packSize: Math.max(1, packSize),
      colorCount: colorEntries.length,
      totalIssuedKg,
      startDate,
      dueDate,
      createdByEmail,
      notes: notes.trim().slice(0, 500),
      createdAt: now,
      updatedAt: now,
    });

    colorEntries.forEach((entry, idx) => {
      const lotNumber = startLotNo + idx;
      const lotNo = String(lotNumber);
      const cutPieces =
        entry.sizeS + entry.sizeM + entry.sizeL + entry.sizeXL + entry.sizeXXL;
      const lotRef = doc(collection(db, 'lots'));

      batch.set(lotRef, {
        lotNo,
        lotNumber,
        catalogId: catalogRef.id,
        catalogRange,
        styleName: styleName.trim().slice(0, 120),
        buyerName: buyerName.trim().slice(0, 100),
        fabricRollId: entry.fabricRoll.id,
        fabricSerialNo: entry.fabricRoll.fabricSerialNo,
        fabricType: entry.fabricRoll.fabricType,
        gsm: entry.fabricRoll.gsm,
        color: entry.fabricRoll.color,
        issuedKg: entry.issuedKg,
        cuttingUnit,
        sizeS: entry.sizeS,
        sizeM: entry.sizeM,
        sizeL: entry.sizeL,
        sizeXL: entry.sizeXL,
        sizeXXL: entry.sizeXXL,
        cutPieces,
        availablePieces: cutPieces,
        missingPieces: 0,
        adasPieces: 0,
        packSize: Math.max(1, packSize),
        packedBoxes: 0,
        dispatchablePieces: 0,
        loosePieces: 0,
        currentStage: 'cutting',
        currentLocation: `${cuttingUnit} — Cutting Done`,
        currentVendorId: '',
        currentVendorName: '',
        activeJobId: '',
        cuttingDate: startDate,
        qcDate: '',
        dispatchDate: '',
        notes: '',
        createdAt: now,
        updatedAt: now,
      });

      // Deduct issued kg from the Fabric Serial Number in Godown
      const nextIssued = Number(
        (entry.fabricRoll.issuedKg + entry.issuedKg).toFixed(2)
      );
      const nextRemaining = Math.max(
        0,
        Number((entry.fabricRoll.receivedKg - nextIssued).toFixed(2))
      );
      batch.update(doc(db, 'fabric_rolls', entry.fabricRoll.id), {
        issuedKg: nextIssued,
        remainingKg: nextRemaining,
        updatedAt: now,
      });
    });

    await batch.commit();
    return catalogRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'catalog_batches');
  }
}

export async function updateLotCuttingCounts(
  lot: ProductionLot,
  sizes: { sizeS: number; sizeM: number; sizeL: number; sizeXL: number; sizeXXL: number }
): Promise<void> {
  const now = new Date().toISOString();
  const cutPieces =
    sizes.sizeS + sizes.sizeM + sizes.sizeL + sizes.sizeXL + sizes.sizeXXL;
  try {
    await updateDoc(doc(db, 'lots', lot.id), {
      ...sizes,
      cutPieces,
      availablePieces: Math.max(0, cutPieces - lot.missingPieces - lot.adasPieces),
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `lots/${lot.id}`);
  }
}

/* ---------------- Stage 3: Flexible Vendor Operations ---------------- */
export async function dispatchLotToVendor(params: {
  lot: ProductionLot;
  processType: VendorProcessType;
  vendor: Vendor;
  givenPieces: number;
  dateGiven: string;
  expectedReturnDate: string;
  expectedReturnUnit: string;
  sequence: number;
  notes: string;
  createdByEmail: string;
}): Promise<string> {
  const now = new Date().toISOString();
  const {
    lot,
    processType,
    vendor,
    givenPieces,
    dateGiven,
    expectedReturnDate,
    expectedReturnUnit,
    sequence,
    notes,
    createdByEmail,
  } = params;

  try {
    const batch = writeBatch(db);
    const jobRef = doc(collection(db, 'vendor_jobs'));
    batch.set(jobRef, {
      lotId: lot.id,
      lotNo: lot.lotNo,
      catalogRange: lot.catalogRange,
      color: lot.color,
      styleName: lot.styleName,
      processType,
      vendorId: vendor.id,
      vendorName: vendor.name,
      sequence,
      givenPieces,
      dateGiven,
      expectedReturnDate,
      expectedReturnUnit,
      receivedPieces: 0,
      dateReceived: '',
      returnedUnit: '',
      missingPieces: 0,
      transferredToVendorName: '',
      transferredToProcess: '',
      status: 'at_vendor',
      debitStatus: 'none',
      debitAmountInr: 0,
      debitSettledDate: '',
      notes: notes.trim().slice(0, 400),
      createdByEmail,
      createdAt: now,
      updatedAt: now,
    });

    batch.update(doc(db, 'lots', lot.id), {
      currentStage: processType,
      currentLocation: vendor.name,
      currentVendorId: vendor.id,
      currentVendorName: vendor.name,
      activeJobId: jobRef.id,
      updatedAt: now,
    });

    await batch.commit();
    return jobRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'vendor_jobs');
  }
}

export async function transferVendorJobDirect(params: {
  currentJob: VendorJob;
  lot: ProductionLot;
  currentVendorDebitRate: number;
  nextProcessType: VendorProcessType;
  nextVendor: Vendor;
  piecesTransferred: number;
  transferDate: string;
  expectedReturnDate: string;
  expectedReturnUnit: string;
  notes: string;
  createdByEmail: string;
}): Promise<string> {
  const now = new Date().toISOString();
  const {
    currentJob,
    lot,
    currentVendorDebitRate,
    nextProcessType,
    nextVendor,
    piecesTransferred,
    transferDate,
    expectedReturnDate,
    expectedReturnUnit,
    notes,
    createdByEmail,
  } = params;

  const missing = Math.max(0, currentJob.givenPieces - piecesTransferred);
  const debitAmt = missing * Math.max(0, currentVendorDebitRate || 0);

  try {
    const batch = writeBatch(db);
    // Close current vendor job as transferred directly to next vendor
    batch.update(doc(db, 'vendor_jobs', currentJob.id), {
      receivedPieces: piecesTransferred,
      dateReceived: transferDate,
      missingPieces: missing,
      transferredToVendorName: nextVendor.name,
      transferredToProcess: nextProcessType,
      status: 'transferred',
      debitStatus: missing > 0 ? 'pending' : 'none',
      debitAmountInr: debitAmt,
      updatedAt: now,
    });

    // Open next vendor job directly
    const nextJobRef = doc(collection(db, 'vendor_jobs'));
    batch.set(nextJobRef, {
      lotId: lot.id,
      lotNo: lot.lotNo,
      catalogRange: lot.catalogRange,
      color: lot.color,
      styleName: lot.styleName,
      processType: nextProcessType,
      vendorId: nextVendor.id,
      vendorName: nextVendor.name,
      sequence: currentJob.sequence + 1,
      givenPieces: piecesTransferred,
      dateGiven: transferDate,
      expectedReturnDate,
      expectedReturnUnit,
      receivedPieces: 0,
      dateReceived: '',
      returnedUnit: '',
      missingPieces: 0,
      transferredToVendorName: '',
      transferredToProcess: '',
      status: 'at_vendor',
      debitStatus: 'none',
      debitAmountInr: 0,
      debitSettledDate: '',
      notes: notes.trim().slice(0, 400),
      createdByEmail,
      createdAt: now,
      updatedAt: now,
    });

    batch.update(doc(db, 'lots', lot.id), {
      currentStage: nextProcessType,
      currentLocation: nextVendor.name,
      currentVendorId: nextVendor.id,
      currentVendorName: nextVendor.name,
      activeJobId: nextJobRef.id,
      availablePieces: piecesTransferred,
      missingPieces: (lot.missingPieces || 0) + missing,
      updatedAt: now,
    });

    await batch.commit();
    return nextJobRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'vendor_jobs');
  }
}

export async function receiveVendorJobAtUnit(params: {
  currentJob: VendorJob;
  lot: ProductionLot;
  vendorDebitRate: number;
  receivedPieces: number;
  dateReceived: string;
  returnedUnit: FactoryUnit;
  notes: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const {
    currentJob,
    lot,
    vendorDebitRate,
    receivedPieces,
    dateReceived,
    returnedUnit,
    notes,
  } = params;

  const missing = Math.max(0, currentJob.givenPieces - receivedPieces);
  const debitAmt = missing * Math.max(0, vendorDebitRate || 0);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'vendor_jobs', currentJob.id), {
      receivedPieces,
      dateReceived,
      returnedUnit,
      missingPieces: missing,
      status: 'received',
      debitStatus: missing > 0 ? 'pending' : 'none',
      debitAmountInr: debitAmt,
      notes: notes.trim() ? notes.trim().slice(0, 400) : currentJob.notes,
      updatedAt: now,
    });

    batch.update(doc(db, 'lots', lot.id), {
      currentStage: 'returned_unit',
      currentLocation: `${returnedUnit} — Ready for QC`,
      currentVendorId: '',
      currentVendorName: '',
      activeJobId: '',
      availablePieces: receivedPieces,
      missingPieces: (lot.missingPieces || 0) + missing,
      updatedAt: now,
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `vendor_jobs/${currentJob.id}`);
  }
}

export async function settleVendorDebitJobs(
  jobIds: string[],
  settledDate: string
): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    jobIds.forEach((id) => {
      batch.update(doc(db, 'vendor_jobs', id), {
        debitStatus: 'settled',
        debitSettledDate: settledDate,
        updatedAt: now,
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'vendor_jobs');
  }
}

/* ---------------- Stage 4 & 5: QC (Adas), Packing (Boxes + Loose), Dispatch ---------------- */
export async function saveQcAndPacking(params: {
  lot: ProductionLot;
  adasPieces: number;
  packSize: number;
  qcDate: string;
  markDispatched: boolean;
  dispatchDate: string;
  notes: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const { lot, adasPieces, packSize, qcDate, markDispatched, dispatchDate, notes } =
    params;
  const baseReturned = Math.max(0, lot.cutPieces - (lot.missingPieces || 0));
  const safeAdas = Math.min(baseReturned, Math.max(0, Math.round(adasPieces)));
  const readyToPack = Math.max(0, baseReturned - safeAdas);
  const split = computeBundleSplit(readyToPack, packSize);

  try {
    await updateDoc(doc(db, 'lots', lot.id), {
      adasPieces: safeAdas,
      availablePieces: readyToPack,
      packSize: split.bundleSize,
      packedBoxes: split.bundles,
      dispatchablePieces: split.dispatchablePieces,
      loosePieces: split.loosePieces,
      currentStage: markDispatched ? 'dispatched' : 'packing',
      currentLocation: markDispatched
        ? 'Dispatched to Customer'
        : `${lot.cuttingUnit} — Packed (${split.bundles} boxes)`,
      qcDate,
      dispatchDate: markDispatched ? dispatchDate : '',
      notes: notes.trim().slice(0, 500),
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `lots/${lot.id}`);
  }
}

/* ---------------- Vendors Directory (Manager) ---------------- */
export async function saveVendor(
  data: Omit<Vendor, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  const now = new Date().toISOString();
  try {
    if (existingId) {
      await updateDoc(doc(db, 'vendors', existingId), {
        ...data,
        updatedAt: now,
      });
    } else {
      await addDoc(collection(db, 'vendors'), {
        ...data,
        createdAt: now,
        updatedAt: now,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'vendors');
  }
}

export async function deleteVendorRecord(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'vendors', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `vendors/${id}`);
  }
}

/* ---------------- Staff Privileges (Manager Only) ---------------- */
export async function saveStaffAccess(
  data: Omit<StaffAccess, 'id' | 'createdAt' | 'updatedAt'>,
  isExisting = false,
  existingCreatedAt?: string
): Promise<void> {
  const now = new Date().toISOString();
  const emailKey = data.email.trim().toLowerCase();
  if (!emailKey) return;
  try {
    await setDoc(doc(db, 'staff_access', emailKey), {
      ...data,
      email: emailKey,
      createdAt: isExisting && existingCreatedAt ? existingCreatedAt : now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staff_access/${emailKey}`);
  }
}

export async function deleteStaffAccess(emailKey: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'staff_access', emailKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `staff_access/${emailKey}`);
  }
}
