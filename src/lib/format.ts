const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrPreciseFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const numFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 1,
});

export function formatInr(value: number, precise = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  return precise ? inrPreciseFormatter.format(safe) : inrFormatter.format(safe);
}

export function formatCompactInr(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  if (abs >= 10000000) {
    return `₹${(safe / 10000000).toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    return `₹${(safe / 100000).toFixed(2)} L`;
  }
  if (abs >= 1000) {
    return `₹${(safe / 1000).toFixed(1)}k`;
  }
  return inrFormatter.format(safe);
}

export function formatKg(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${numFormatter.format(safe)} kg`;
}

export function formatPieces(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${Math.round(safe).toLocaleString('en-IN')} pcs`;
}

export function formatQty(value: number, unit: 'kg' | 'pieces'): string {
  return unit === 'kg' ? formatKg(value) : formatPieces(value);
}

export function computeBundleSplit(
  readyPieces: number,
  bundleSize = 10
): {
  readyPieces: number;
  bundleSize: number;
  bundles: number;
  dispatchablePieces: number;
  loosePieces: number;
} {
  const safeReady = Math.max(0, Math.round(readyPieces || 0));
  const safeBundle = Math.max(1, Math.round(bundleSize || 10));
  const bundles = Math.floor(safeReady / safeBundle);
  const dispatchablePieces = bundles * safeBundle;
  const loosePieces = safeReady - dispatchablePieces;
  return {
    readyPieces: safeReady,
    bundleSize: safeBundle,
    bundles,
    dispatchablePieces,
    loosePieces,
  };
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function isOverdue(isoDate: string): boolean {
  if (!isoDate) return false;
  return isoDate < todayIsoDate();
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const escapeCell = (cell: string | number | boolean | null | undefined) => {
    const str = cell == null ? '' : String(cell);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
