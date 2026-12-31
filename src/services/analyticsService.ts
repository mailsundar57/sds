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

function getQuarterKey(iso: string): { key: string; label: string } {
  const dt = parseUtcDate(iso);
  const year = dt.getUTCFullYear();
  const quarter = Math.floor(dt.getUTCMonth() / 3) + 1;
  const key = `${year}-Q${quarter}`;
  const label = `Q${quarter} '${String(year).slice(-2)}`;
  return { key, label };
}

export function isCuttingStage(stageName: string): boolean {
  return stageName.toLowerCase().includes('cut');
}

export function isFinishingOrDispatchStage(stageName: string): boolean {
  const s = stageName.toLowerCase();
  return (
    s.includes('qc') ||
    s.includes('check') ||
    s.includes('pack') ||
    s.includes('iron') ||
    s.includes('dispatch')
  );
}

export function getCuttingOrder(stages: WorkflowStage[]): number {
  const cut = stages.find(
    (s) => s.code.toUpperCase() === 'CUT' || isCuttingStage(s.name)
  );
  return cut ? cut.order : 5;
}

export function isPostCuttingStage(
  stage: Pick<WorkflowStage, 'name' | 'code' | 'order' | 'category'>,
  allStages?: WorkflowStage[]
): boolean {
  if (stage.code.toUpperCase() === 'CUT' || isCuttingStage(stage.name)) {
    return true;
  }
  if (
    stage.category === 'production' ||
    stage.category === 'value_add' ||
    stage.category === 'finishing' ||
    stage.category === 'dispatch'
  ) {
    return true;
  }
  if (allStages && allStages.length > 0) {
    return stage.order >= getCuttingOrder(allStages);
  }
  return stage.order >= 5;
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
        cutPieces: 0,
        pieces: 0,
        adasPieces: 0,
        loosePieces: 0,
        kg: 0,
        costInr: 0,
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
  } else if (granularity === 'quarterly') {
    const nowDt = parseUtcDate(today);
    const curYear = nowDt.getUTCFullYear();
    const curQ = Math.floor(nowDt.getUTCMonth() / 3); // 0..3
    for (let qOffset = 7; qOffset >= 0; qOffset--) {
      const totalQ = curYear * 4 + curQ - qOffset;
      const y = Math.floor(totalQ / 4);
      const qIndex = ((totalQ % 4) + 4) % 4;
      const key = `${y}-Q${qIndex + 1}`;
      const label = `Q${qIndex + 1} '${String(y).slice(-2)}`;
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
    } else if (granularity === 'quarterly') {
      bucketKey = getQuarterKey(mv.activityDate).key;
    } else {
      bucketKey = mv.activityDate.slice(0, 4);
      if (!buckets.has(bucketKey)) {
        ensure(bucketKey, bucketKey);
      }
    }

    const bucket = buckets.get(bucketKey);
    if (!bucket) continue;

    if (mv.unit === 'pieces') {
      if (isCuttingStage(mv.stageName)) {
        bucket.cutPieces += mv.qtyProcessed;
      } else {
        bucket.pieces += mv.qtyProcessed;
      }
      bucket.adasPieces += mv.rejectedQty || 0;
      bucket.loosePieces += mv.looseQty || 0;
    } else {
      bucket.kg += mv.qtyProcessed;
      bucket.wastageKg += mv.wastageQty || 0;
    }
    bucket.costInr += mv.totalCostInr || 0;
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
      (acc, m) => acc + (m.rejectedQty || 0) + (m.wastageQty || 0),
      0
    );
    const avgRejectionPct =
      totalProcessed > 0
        ? Number(((totalLoss / totalProcessed) * 100).toFixed(1))
        : 0;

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
      const effectiveUnit = isPostCuttingStage(stage, stages)
        ? 'pieces'
        : stage.unit;
      return {
        stageName: stage.name,
        stageCode: stage.code,
        locationType: stage.defaultLocationType,
        unit: effectiveUnit,
        lotCount: stageLots.length,
        targetPieces: stageLots.reduce(
          (acc, l) => acc + (l.cutPieces || l.targetPieces),
          0
        ),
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

  const periodCutPieces = trendBuckets.reduce((sum, b) => sum + b.cutPieces, 0);
  const periodPieces = trendBuckets.reduce((sum, b) => sum + b.pieces, 0);
  const periodAdasPieces = trendBuckets.reduce(
    (sum, b) => sum + b.adasPieces,
    0
  );
  const periodLoosePieces = trendBuckets.reduce(
    (sum, b) => sum + b.loosePieces,
    0
  );
  const periodKg = trendBuckets.reduce((sum, b) => sum + b.kg, 0);
  const periodCostInr = trendBuckets.reduce((sum, b) => sum + b.costInr, 0);
  const periodWastageKg = trendBuckets.reduce((sum, b) => sum + b.wastageKg, 0);

  const denomForAdas =
    periodCutPieces > 0
      ? periodCutPieces
      : periodPieces + periodAdasPieces + periodLoosePieces;

  const adasRatePct =
    denomForAdas > 0
      ? Number(((periodAdasPieces / denomForAdas) * 100).toFixed(2))
      : 0;

  const periodBundles = Math.floor(periodPieces / 10);

  const avgCostPerPiece =
    periodPieces > 0 ? Math.round(periodCostInr / periodPieces) : 0;

  const cumulativeLooseStock = lots.reduce(
    (sum, l) => sum + (l.loosePieces || 0),
    0
  );
  const cumulativeAdasStock = lots.reduce(
    (sum, l) => sum + (l.rejectedPieces || 0),
    0
  );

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
    periodCutPieces,
    periodPieces,
    periodBundles,
    periodAdasPieces,
    periodLoosePieces,
    adasRatePct,
    periodKg,
    periodCostInr,
    periodWastageKg,
    avgCostPerPiece,
    cumulativeLooseStock,
    cumulativeAdasStock,
    openVendorChallans,
    overdueChallans,
    lowStockMaterials,
    totalInventoryValueInr,
    totalInventoryKg,
    yarnStartCount,
    fabricStartCount,
  };
}
