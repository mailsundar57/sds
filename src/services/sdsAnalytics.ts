import { addDaysIso, todayIsoDate } from '../lib/format';
import type {
  FabricRoll,
  LotStage,
  ProductionLot,
  StageWipRow,
  TrendBucket,
  TrendGranularity,
  Vendor,
  VendorDebitSummary,
  VendorJob,
} from '../types/domain';

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function getIsoWeekKey(iso: string): { key: string; label: string } {
  const dt = parseUtcDate(iso);
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() - day + 1);
  const key = dt.toISOString().slice(0, 10);
  const label = dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
  return { key, label: `Wk ${label}` };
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
  const q = Math.floor(dt.getUTCMonth() / 3) + 1;
  return { key: `${year}-Q${q}`, label: `Q${q} '${String(year).slice(-2)}` };
}

export function computeGoldenTally(lot: ProductionLot) {
  const cut = lot.cutPieces || 0;
  const accounted =
    (lot.dispatchablePieces || 0) +
    (lot.loosePieces || 0) +
    (lot.adasPieces || 0) +
    (lot.missingPieces || 0);
  const isFinished =
    lot.currentStage === 'packing' || lot.currentStage === 'dispatched';
  const variance = isFinished ? cut - accounted : 0;
  return {
    cut,
    dispatchable: lot.dispatchablePieces || 0,
    loose: lot.loosePieces || 0,
    adas: lot.adasPieces || 0,
    missing: lot.missingPieces || 0,
    accounted,
    variance,
    isBalanced: !isFinished || variance === 0,
  };
}

export function buildSdsTrendSeries(
  lots: ProductionLot[],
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
        dispatchablePieces: 0,
        adasPieces: 0,
        loosePieces: 0,
        missingPieces: 0,
        boxes: 0,
      };
      buckets.set(key, existing);
    }
    return existing;
  };

  if (granularity === 'daily') {
    for (let i = 13; i >= 0; i--) {
      const iso = addDaysIso(today, -i);
      const dt = parseUtcDate(iso);
      ensure(
        iso,
        dt.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          timeZone: 'UTC',
        })
      );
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
      const { key, label } = getMonthKey(dt.toISOString().slice(0, 10));
      ensure(key, label);
    }
  } else if (granularity === 'quarterly') {
    const nowDt = parseUtcDate(today);
    const curYear = nowDt.getUTCFullYear();
    const curQ = Math.floor(nowDt.getUTCMonth() / 3);
    for (let qOffset = 7; qOffset >= 0; qOffset--) {
      const totalQ = curYear * 4 + curQ - qOffset;
      const y = Math.floor(totalQ / 4);
      const qIdx = ((totalQ % 4) + 4) % 4;
      ensure(`${y}-Q${qIdx + 1}`, `Q${qIdx + 1} '${String(y).slice(-2)}`);
    }
  } else {
    const currentYear = parseUtcDate(today).getUTCFullYear();
    for (let y = currentYear - 2; y <= currentYear; y++) {
      ensure(String(y), String(y));
    }
  }

  const bucketKeyFor = (iso: string): string => {
    if (granularity === 'daily') return iso;
    if (granularity === 'weekly') return getIsoWeekKey(iso).key;
    if (granularity === 'monthly') return iso.slice(0, 7);
    if (granularity === 'quarterly') return getQuarterKey(iso).key;
    const yr = iso.slice(0, 4);
    if (!buckets.has(yr)) ensure(yr, yr);
    return yr;
  };

  for (const lot of lots) {
    // Use dispatch/QC date for finished metrics, cuttingDate for cut metrics
    if (lot.cuttingDate) {
      const b = buckets.get(bucketKeyFor(lot.cuttingDate));
      if (b) b.cutPieces += lot.cutPieces || 0;
    }

    const outcomeDate = lot.dispatchDate || lot.qcDate || lot.cuttingDate;
    if (outcomeDate) {
      const b = buckets.get(bucketKeyFor(outcomeDate));
      if (b) {
        b.dispatchablePieces += lot.dispatchablePieces || 0;
        b.adasPieces += lot.adasPieces || 0;
        b.loosePieces += lot.loosePieces || 0;
        b.missingPieces += lot.missingPieces || 0;
        b.boxes += lot.packedBoxes || 0;
      }
    }
  }

  return Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
}

export function buildSdsStageWip(lots: ProductionLot[]): StageWipRow[] {
  const active = lots.filter((l) => l.currentStage !== 'dispatched');
  const stageDefs: { stage: LotStage; code: string; label: string; isVendor: boolean }[] = [
    { stage: 'cutting', code: 'CUT', label: 'Cutting Done (Ready)', isVendor: false },
    { stage: 'embroidery', code: 'EMB', label: 'At Embroidery Vendor', isVendor: true },
    { stage: 'printing', code: 'PRT', label: 'At Printing Vendor', isVendor: true },
    { stage: 'stitching', code: 'STH', label: 'At Stitching Section', isVendor: true },
    { stage: 'returned_unit', code: 'RET', label: 'Returned to Unit', isVendor: false },
    { stage: 'qc', code: 'QCK', label: 'Checking / QC', isVendor: false },
    { stage: 'packing', code: 'PCK', label: 'Packing (Boxes)', isVendor: false },
  ];

  return stageDefs.map((def) => {
    const matched = active.filter((l) => l.currentStage === def.stage);
    return {
      ...def,
      lotCount: matched.length,
      pieces: matched.reduce(
        (sum, l) => sum + (l.availablePieces || l.cutPieces || 0),
        0
      ),
    };
  });
}

export function buildVendorDebitSummaries(
  vendors: Vendor[],
  jobs: VendorJob[]
): VendorDebitSummary[] {
  const processVendors = vendors.filter((v) => v.vendorType !== 'fabric_supplier');
  return processVendors.map((vendor) => {
    const vJobs = jobs.filter(
      (j) => j.vendorId === vendor.id || j.vendorName === vendor.name
    );
    const active = vJobs.filter((j) => j.status === 'at_vendor');
    const shortageJobs = vJobs
      .filter((j) => j.missingPieces > 0)
      .sort((a, b) =>
        (b.dateReceived || b.dateGiven).localeCompare(a.dateReceived || a.dateGiven)
      );

    const pendingJobs = shortageJobs.filter((j) => j.debitStatus === 'pending');
    const settledJobs = shortageJobs.filter((j) => j.debitStatus === 'settled');

    return {
      vendor,
      activeJobsCount: active.length,
      piecesCurrentlyOutside: active.reduce((s, j) => s + j.givenPieces, 0),
      totalJobsCount: vJobs.length,
      pendingMissingPieces: pendingJobs.reduce((s, j) => s + j.missingPieces, 0),
      pendingDebitInr: pendingJobs.reduce(
        (s, j) => s + (j.debitAmountInr || j.missingPieces * (vendor.debitRatePerPieceInr || 0)),
        0
      ),
      settledMissingPieces: settledJobs.reduce((s, j) => s + j.missingPieces, 0),
      settledDebitInr: settledJobs.reduce((s, j) => s + (j.debitAmountInr || 0), 0),
      shortageJobs,
    };
  });
}

export function computeSdsDashboardKpis(
  fabricRolls: FabricRoll[],
  lots: ProductionLot[],
  vendorJobs: VendorJob[],
  trendBuckets: TrendBucket[]
) {
  const periodCut = trendBuckets.reduce((s, b) => s + b.cutPieces, 0);
  const periodDispatchable = trendBuckets.reduce(
    (s, b) => s + b.dispatchablePieces,
    0
  );
  const periodAdas = trendBuckets.reduce((s, b) => s + b.adasPieces, 0);
  const periodLoose = trendBuckets.reduce((s, b) => s + b.loosePieces, 0);
  const periodMissing = trendBuckets.reduce((s, b) => s + b.missingPieces, 0);
  const periodBoxes = trendBuckets.reduce((s, b) => s + b.boxes, 0);

  const activeLots = lots.filter((l) => l.currentStage !== 'dispatched');
  const lotsAtVendors = activeLots.filter(
    (l) =>
      l.currentStage === 'embroidery' ||
      l.currentStage === 'printing' ||
      l.currentStage === 'stitching'
  );

  const pendingVendorMissing = vendorJobs
    .filter((j) => j.missingPieces > 0 && j.debitStatus === 'pending')
    .reduce((s, j) => s + j.missingPieces, 0);

  const pendingVendorDebitInr = vendorJobs
    .filter((j) => j.missingPieces > 0 && j.debitStatus === 'pending')
    .reduce((s, j) => s + (j.debitAmountInr || 0), 0);

  const godownRemainingKg = fabricRolls.reduce((s, r) => s + r.remainingKg, 0);
  const totalLooseStock = lots.reduce((s, l) => s + (l.loosePieces || 0), 0);
  const totalAdasStock = lots.reduce((s, l) => s + (l.adasPieces || 0), 0);

  const denom =
    periodCut > 0
      ? periodCut
      : periodDispatchable + periodLoose + periodAdas + periodMissing;
  const adasRatePct =
    denom > 0 ? Number(((periodAdas / denom) * 100).toFixed(2)) : 0;

  return {
    periodCut,
    periodDispatchable,
    periodAdas,
    periodLoose,
    periodMissing,
    periodBoxes,
    adasRatePct,
    activeLotsCount: activeLots.length,
    lotsAtVendorsCount: lotsAtVendors.length,
    pendingVendorMissing,
    pendingVendorDebitInr,
    godownRemainingKg,
    totalLooseStock,
    totalAdasStock,
  };
}
