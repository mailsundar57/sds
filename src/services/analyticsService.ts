import { addDaysIso, isOverdue, todayIsoDate } from '../lib/format';
import type {
  MaterialItem,
  MovementRecord,
  ProductionLot,
  StageWipSummary,
  TrendBucket,
  TrendGranularity,
  Vendor,
  VendorSummary,
  WorkflowStage,
} from '../types/domain';

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function getIsoWeekKey(iso: string): { key: string; label: string } {
  const dt = parseUtcDate(iso);
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() - day + 1); // Monday start
  const weekStartIso = dt.toISOString().slice(0, 10);
  const label = dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
  return { key: weekStartIso, label: `Wk ${label}` };
}

function getMonthKey(iso: string): { key: string; label: string } {
  const key = iso.slice(0, 7);
  const [y, m] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, 1));
  const label = dt.toLocaleDateString('en-IN', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
  return { key, label };
}

export function buildTrendSeries(
  movements: MovementRecord[],
  granularity: TrendGranularity
): TrendBucket[] {
  const today = todayIsoDate();
  const buckets = new Map<string, TrendBucket>();

  const ensure = (key: string, label: string): TrendBucket => {
    let existing = buckets.get(key);
    if (!existing) {
      existing = {
        key,
        label,
        pieces: 0,
        kg: 0,
        costInr: 0,
        rejectedQty: 0,
        wastageKg: 0,
        vendorMoves: 0,
        internalMoves: 0,
      };
      buckets.set(key, existing);
    }
    return existing;
  };

  if (granularity === 'daily') {
    for (let i = 13; i >= 0; i--) {
      const iso = addDaysIso(today, -i);
      const dt = parseUtcDate(iso);
      const label = dt.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        timeZone: 'UTC',
      });
      ensure(iso, label);
    }
  } else if (granularity === 'weekly') {
    for (let w = 11; w >= 0; w--) {
      const iso = addDaysIso(today, -w * 7);
      const { key, label } = getIsoWeekKey(iso);
      ensure(key, label);
    }
  } else if (granularity === 'monthly') {
    const nowDt = parseUtcDate(today);
    for (let m = 11; m >= 0; m--) {
      const dt = new Date(
        Date.UTC(nowDt.getUTCFullYear(), nowDt.getUTCMonth() - m, 1)
      );
      const iso = dt.toISOString().slice(0, 10);
      const { key, label } = getMonthKey(iso);
      ensure(key, label);
    }
  } else {
    const currentYear = parseUtcDate(today).getUTCFullYear();
    for (let y = currentYear - 2; y <= currentYear; y++) {
      ensure(String(y), String(y));
    }
  }

  for (const mv of movements) {
    if (!mv.activityDate) continue;
    let bucketKey = '';
    if (granularity === 'daily') {
      bucketKey = mv.activityDate;
    } else if (granularity === 'weekly') {
      bucketKey = getIsoWeekKey(mv.activityDate).key;
    } else if (granularity === 'monthly') {
      bucketKey = mv.activityDate.slice(0, 7);
    } else {
      bucketKey = mv.activityDate.slice(0, 4);
      if (!buckets.has(bucketKey)) {
        ensure(bucketKey, bucketKey);
      }
    }

    const bucket = buckets.get(bucketKey);
    if (!bucket) continue;

    if (mv.unit === 'pieces') {
      bucket.pieces += mv.qtyProcessed;
      bucket.rejectedQty += mv.rejectedQty;
    } else {
      bucket.kg += mv.qtyProcessed;
      bucket.wastageKg += mv.wastageQty;
    }
    bucket.costInr += mv.totalCostInr;
    if (mv.locationType === 'vendor') {
      bucket.vendorMoves += 1;
    } else {
      bucket.internalMoves += 1;
    }
  }

  return Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
}

export function buildVendorSummaries(
  vendors: Vendor[],
  movements: MovementRecord[]
): VendorSummary[] {
  return vendors.map((vendor) => {
    const vMoves = movements.filter(
      (m) => m.vendorId === vendor.id || m.vendorName === vendor.name
    );
    const openOutward = vMoves.filter(
      (m) => m.direction === 'outward_vendor' && m.status === 'open'
    );
    const overdue = openOutward.filter(
      (m) => m.expectedReturnDate && isOverdue(m.expectedReturnDate)
    );
    const pendingKg = openOutward
      .filter((m) => m.unit === 'kg')
      .reduce((acc, m) => acc + m.qtyProcessed, 0);
    const pendingPieces = openOutward
      .filter((m) => m.unit === 'pieces')
      .reduce((acc, m) => acc + m.qtyProcessed, 0);
    const totalSpendInr = vMoves.reduce((acc, m) => acc + m.totalCostInr, 0);

    const totalProcessed = vMoves.reduce((acc, m) => acc + m.qtyProcessed, 0);
    const totalLoss = vMoves.reduce(
      (acc, m) => acc + m.rejectedQty + m.wastageQty,
      0
    );
    const avgRejectionPct =
      totalProcessed > 0 ? Number(((totalLoss / totalProcessed) * 100).toFixed(1)) : 0;

    return {
      vendor,
      openChallans: openOutward.length,
      overdueChallans: overdue.length,
      pendingKg,
      pendingPieces,
      totalSpendInr,
      totalMoves: vMoves.length,
      avgRejectionPct,
    };
  });
}

export function buildStageWip(
  stages: WorkflowStage[],
  lots: ProductionLot[]
): StageWipSummary[] {
  const activeLots = lots.filter(
    (l) => l.status !== 'dispatched' && l.status !== 'completed'
  );
  return stages
    .filter((s) => s.isActive && s.category !== 'dispatch')
    .sort((a, b) => a.order - b.order)
    .map((stage) => {
      const stageLots = activeLots.filter(
        (l) =>
          l.currentStageId === stage.id ||
          l.currentStageName.toLowerCase() === stage.name.toLowerCase()
      );
      return {
        stageName: stage.name,
        stageCode: stage.code,
        locationType: stage.defaultLocationType,
        unit: stage.unit,
        lotCount: stageLots.length,
        targetPieces: stageLots.reduce((acc, l) => acc + l.targetPieces, 0),
        materialKg: stageLots.reduce(
          (acc, l) => acc + (l.actualMaterialKg || l.plannedMaterialKg),
          0
        ),
      };
    });
}

export function computeDashboardKpis(
  lots: ProductionLot[],
  movements: MovementRecord[],
  materials: MaterialItem[],
  trendBuckets: TrendBucket[]
) {
  const activeLots = lots.filter(
    (l) => l.status !== 'dispatched' && l.status !== 'completed'
  );
  const lotsAtVendors = activeLots.filter(
    (l) => l.status === 'at_vendor' || l.currentLocationType === 'vendor'
  );
  const lotsInHouse = activeLots.filter(
    (l) => l.status !== 'at_vendor' && l.currentLocationType === 'internal'
  );

  const periodPieces = trendBuckets.reduce((sum, b) => sum + b.pieces, 0);
  const periodKg = trendBuckets.reduce((sum, b) => sum + b.kg, 0);
  const periodCostInr = trendBuckets.reduce((sum, b) => sum + b.costInr, 0);
  const periodRejected = trendBuckets.reduce((sum, b) => sum + b.rejectedQty, 0);
  const periodWastageKg = trendBuckets.reduce((sum, b) => sum + b.wastageKg, 0);

  const rejectionRatePct =
    periodPieces > 0
      ? Number(((periodRejected / (periodPieces + periodRejected)) * 100).toFixed(1))
      : 0;

  const avgCostPerPiece =
    periodPieces > 0 ? Math.round(periodCostInr / periodPieces) : 0;

  const openVendorChallans = movements.filter(
    (m) => m.direction === 'outward_vendor' && m.status === 'open'
  );
  const overdueChallans = openVendorChallans.filter(
    (m) => m.expectedReturnDate && isOverdue(m.expectedReturnDate)
  );

  const lowStockMaterials = materials.filter(
    (m) => m.stockKg <= m.reorderLevelKg
  );
  const totalInventoryValueInr = materials.reduce(
    (sum, m) => sum + m.stockKg * m.costPerKgInr,
    0
  );
  const totalInventoryKg = materials.reduce((sum, m) => sum + m.stockKg, 0);

  const yarnStartCount = lots.filter((l) => l.startSource === 'yarn').length;
  const fabricStartCount = lots.filter((l) => l.startSource === 'fabric').length;

  return {
    activeLotsCount: activeLots.length,
    lotsAtVendorsCount: lotsAtVendors.length,
    lotsInHouseCount: lotsInHouse.length,
    wipPieces: activeLots.reduce((sum, l) => sum + l.targetPieces, 0),
    periodPieces,
    periodKg,
    periodCostInr,
    periodWastageKg,
    rejectionRatePct,
    avgCostPerPiece,
    openVendorChallans,
    overdueChallans,
    lowStockMaterials,
    totalInventoryValueInr,
    totalInventoryKg,
    yarnStartCount,
    fabricStartCount,
  };
}
