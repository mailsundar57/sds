export type FactoryUnit = 'Unit 1' | 'Unit 2' | 'Unit 3' | 'Unit 4';
export type UnitScope = 'All Units' | FactoryUnit;

export type VendorType =
  | 'fabric_supplier'
  | 'stitching_section'
  | 'embroidery'
  | 'printing';

export type VendorProcessType = 'embroidery' | 'printing' | 'stitching';

export type LotStage =
  | 'cutting'
  | 'embroidery'
  | 'printing'
  | 'stitching'
  | 'returned_unit'
  | 'qc'
  | 'packing'
  | 'dispatched';

export type VendorJobStatus = 'at_vendor' | 'transferred' | 'received';
export type DebitStatus = 'none' | 'pending' | 'settled';

export type TrendGranularity =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly';

export type AppTab =
  | 'dashboard'
  | 'fabric'
  | 'cutting'
  | 'vendor_ops'
  | 'qc_packing'
  | 'vendor_ledger'
  | 'team';

export interface FabricRoll {
  id: string;
  fabricSerialNo: string;
  supplierName: string;
  unit: FactoryUnit;
  fabricType: string;
  gsm: string;
  color: string;
  receivedKg: number;
  issuedKg: number;
  remainingKg: number;
  rolls: number;
  accessory1: string;
  accessory1Qty: number;
  accessory2: string;
  accessory2Qty: number;
  amountInr: number;
  billId: string;
  hasPhoto: boolean;
  receivedDate: string;
  receivedByEmail: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface FabricPhoto {
  id: string;
  fabricRollId: string;
  dataUrl: string;
  uploadedByEmail: string;
  createdAt: string;
}

export interface CatalogBatch {
  id: string;
  catalogRange: string; // e.g. "1001-1008"
  startLotNo: number;
  endLotNo: number;
  styleName: string;
  buyerName: string;
  fabricType: string;
  gsm: string;
  cuttingUnit: FactoryUnit;
  packSize: number; // e.g. 8 pcs/box or 10 pcs/bundle
  colorCount: number;
  totalIssuedKg: number;
  startDate: string;
  dueDate: string;
  createdByEmail: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductionLot {
  id: string;
  lotNo: string; // e.g. "1001"
  lotNumber: number; // 1001
  catalogId: string;
  catalogRange: string; // "1001-1008"
  styleName: string;
  buyerName: string;
  fabricRollId: string;
  fabricSerialNo: string;
  fabricType: string;
  gsm: string;
  color: string;
  issuedKg: number;
  cuttingUnit: FactoryUnit;
  sizeS: number;
  sizeM: number;
  sizeL: number;
  sizeXL: number;
  sizeXXL: number;
  cutPieces: number;
  availablePieces: number; // good pieces currently moving through the floor
  missingPieces: number; // sum of vendor shortages
  adasPieces: number; // QC rejects
  packSize: number; // 8 or 10
  packedBoxes: number;
  dispatchablePieces: number; // packedBoxes * packSize
  loosePieces: number; // remainder < packSize
  currentStage: LotStage;
  currentLocation: string;
  currentVendorId: string;
  currentVendorName: string;
  activeJobId: string;
  cuttingDate: string;
  qcDate: string;
  dispatchDate: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface VendorJob {
  id: string;
  lotId: string;
  lotNo: string;
  catalogRange: string;
  color: string;
  styleName: string;
  processType: VendorProcessType;
  vendorId: string;
  vendorName: string;
  sequence: number;
  givenPieces: number;
  dateGiven: string;
  expectedReturnDate: string;
  expectedReturnUnit: string;
  receivedPieces: number;
  dateReceived: string;
  returnedUnit: string;
  missingPieces: number;
  transferredToVendorName: string;
  transferredToProcess: string;
  status: VendorJobStatus;
  debitStatus: DebitStatus;
  debitAmountInr: number;
  debitSettledDate: string;
  notes: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface Vendor {
  id: string;
  name: string;
  vendorType: VendorType;
  contactName: string;
  phone: string;
  location: string;
  debitRatePerPieceInr: number;
  isActive: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffAccess {
  id: string; // lowercase email
  email: string;
  displayName: string;
  unitScope: UnitScope;
  isManager?: boolean;
  canFabric: boolean;
  canCutting: boolean;
  canVendorOps: boolean;
  canQcPacking: boolean;
  canManageVendors?: boolean;
  canViewCosts: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EffectivePermissions {
  isManager: boolean;
  isAuthorized: boolean;
  displayName: string;
  email: string;
  unitScope: UnitScope;
  canDashboard: boolean;
  canFabric: boolean;
  canCutting: boolean;
  canVendorOps: boolean;
  canQcPacking: boolean;
  canVendorLedger: boolean;
  canManageTeam: boolean;
  canManageVendors: boolean;
  canViewCosts: boolean;
}

export interface TrendBucket {
  key: string;
  label: string;
  cutPieces: number;
  dispatchablePieces: number;
  adasPieces: number;
  loosePieces: number;
  missingPieces: number;
  boxes: number;
}

export interface StageWipRow {
  stage: LotStage;
  code: string;
  label: string;
  isVendor: boolean;
  lotCount: number;
  pieces: number;
}

export interface VendorDebitSummary {
  vendor: Vendor;
  activeJobsCount: number;
  piecesCurrentlyOutside: number;
  totalJobsCount: number;
  pendingMissingPieces: number;
  pendingDebitInr: number;
  settledMissingPieces: number;
  settledDebitInr: number;
  shortageJobs: VendorJob[];
}

export const FACTORY_UNITS: FactoryUnit[] = [
  'Unit 1',
  'Unit 2',
  'Unit 3',
  'Unit 4',
];

export const STANDARD_COLORS: string[] = [
  'Navy Blue',
  'Pure White',
  'Jet Black',
  'Heather Grey',
  'Royal Blue',
  'Bottle Green',
  'Wine Maroon',
  'Mustard Gold',
  'Sage Olive',
  'Crimson Red',
];

export const FABRIC_TYPES: string[] = [
  '100% Cotton Single Jersey',
  'Cotton Pique (Polo)',
  'Cotton French Terry',
  'Polyester Dot Knit (Dry-Fit)',
  'Polyester Micro PP (Sports)',
  'Polyester Honeycomb / Mesh',
  'Polyester Interlock (Jersey)',
  'Polyester Nirmal / Lycra Sports',
  'Poly-Cotton Blend (60/40)',
];

export const STANDARD_GSMS: string[] = [
  '130 GSM',
  '140 GSM',
  '160 GSM',
  '180 GSM',
  '200 GSM',
  '220 GSM',
  '240 GSM',
  '260 GSM',
  '280 GSM',
];

export const MANAGER_EMAIL = 'mailsundar57@gmail.com';
