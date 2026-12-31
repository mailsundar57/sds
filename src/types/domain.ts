export type StageCategory =
  | 'material'
  | 'fabric_prep'
  | 'production'
  | 'value_add'
  | 'finishing'
  | 'dispatch';

export type LocationType = 'internal' | 'vendor';
export type TrackingUnit = 'kg' | 'pieces';
export type StartSource = 'yarn' | 'fabric';
export type MaterialType = 'yarn' | 'grey_fabric' | 'dyed_fabric' | 'trim';

export type LotStatus =
  | 'planned'
  | 'in_progress'
  | 'at_vendor'
  | 'completed'
  | 'dispatched'
  | 'on_hold';

export type LotPriority = 'low' | 'normal' | 'high' | 'urgent';

export type MovementDirection =
  | 'internal_run'
  | 'outward_vendor'
  | 'inward_vendor';

export type MovementStatus = 'open' | 'completed';

export type TrendGranularity =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly';

export interface WorkflowStage {
  id: string;
  ownerId: string;
  name: string;
  code: string;
  order: number;
  category: StageCategory;
  defaultLocationType: LocationType;
  unit: TrackingUnit;
  expectedLossPct: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Vendor {
  id: string;
  ownerId: string;
  name: string;
  specialty: string;
  contactName: string;
  phone: string;
  location: string;
  rateInr: number;
  rateUnit: TrackingUnit;
  leadTimeDays: number;
  isActive: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialItem {
  id: string;
  ownerId: string;
  name: string;
  materialType: MaterialType;
  color: string;
  gsmOrCount: string;
  stockKg: number;
  reorderLevelKg: number;
  costPerKgInr: number;
  supplierName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductionLot {
  id: string;
  ownerId: string;
  lotCode: string;
  styleName: string;
  buyerName: string;
  startSource: StartSource;
  fabricSpec: string;
  color: string;
  sizeBreakdown: string;
  targetPieces: number;
  cutPieces: number;
  completedPieces: number;
  rejectedPieces: number; // Adas pieces (QC rejects)
  bundleSize: number;
  dispatchablePieces: number;
  loosePieces: number;
  plannedMaterialKg: number;
  actualMaterialKg: number;
  wastageKg: number;
  budgetCostInr: number;
  actualCostInr: number;
  sellingPricePerPieceInr: number;
  currentStageId: string;
  currentStageName: string;
  currentLocationType: LocationType;
  currentVendorId: string;
  currentVendorName: string;
  status: LotStatus;
  priority: LotPriority;
  startDate: string;
  dueDate: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MovementRecord {
  id: string;
  ownerId: string;
  lotId: string;
  lotCode: string;
  styleName: string;
  stageId: string;
  stageName: string;
  locationType: LocationType;
  vendorId: string;
  vendorName: string;
  direction: MovementDirection;
  challanNo: string;
  unit: TrackingUnit;
  qtyProcessed: number;
  rejectedQty: number; // Adas pieces
  looseQty: number; // Loose pieces (< bundleSize)
  bundleSize: number;
  wastageQty: number;
  ratePerUnitInr: number;
  totalCostInr: number;
  status: MovementStatus;
  activityDate: string;
  expectedReturnDate: string;
  notes: string;
  createdAt: string;
}

export interface TrendBucket {
  key: string;
  label: string;
  cutPieces: number;
  pieces: number; // Dispatchable / ready pieces
  adasPieces: number;
  loosePieces: number;
  kg: number;
  costInr: number;
  wastageKg: number;
  vendorMoves: number;
  internalMoves: number;
}

export interface VendorSummary {
  vendor: Vendor;
  openChallans: number;
  overdueChallans: number;
  pendingKg: number;
  pendingPieces: number;
  totalSpendInr: number;
  totalMoves: number;
  avgRejectionPct: number;
}

export interface StageWipSummary {
  stageName: string;
  stageCode: string;
  locationType: LocationType;
  unit: TrackingUnit;
  lotCount: number;
  targetPieces: number;
  materialKg: number;
}

export type AppTab =
  | 'dashboard'
  | 'lots'
  | 'movements'
  | 'vendors'
  | 'inventory'
  | 'workflow';
