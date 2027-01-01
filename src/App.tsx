import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  Boxes,
  Building2,
  ExternalLink,
  Lock,
  LogIn,
  LogOut,
  PackageCheck,
  Scissors,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { CuttingView } from './components/CuttingView';
import { FabricGodownView } from './components/FabricGodownView';
import { ManagerDashboardView } from './components/ManagerDashboardView';
import { QcPackingView } from './components/QcPackingView';
import { TeamAccessView } from './components/TeamAccessView';
import { VendorLedgerView } from './components/VendorLedgerView';
import { VendorOpsView } from './components/VendorOpsView';
import { buildSdsSampleDataset } from './config/sdsSampleData';
import {
  auth,
  getStandaloneUrl,
  isEmbeddedPreview,
  signInWithGoogleAccount,
  signOutAccount,
} from './lib/firebase';
import {
  createCatalogBatchWithLots,
  createFabricRollBatch,
  deleteFabricRoll,
  deleteStaffAccess,
  deleteVendorRecord,
  dispatchLotToVendor,
  fetchOwnStaffAccess,
  receiveVendorJobAtUnit,
  resolvePermissions,
  saveQcAndPacking,
  saveStaffAccess,
  saveVendor,
  seedSdsSampleWorkspace,
  settleVendorDebitJobs,
  subscribeAuthorizedCollections,
  transferVendorJobDirect,
  updateLotCuttingCounts,
} from './services/sdsFirestoreService';
import {
  MANAGER_EMAIL,
  type AppTab,
  type CatalogBatch,
  type EffectivePermissions,
  type FabricRoll,
  type FactoryUnit,
  type ProductionLot,
  type StaffAccess,
  type Vendor,
  type VendorJob,
} from './types/domain';

const TAB_TITLES: Record<AppTab, string> = {
  dashboard: 'Manager Dashboard',
  fabric: 'Fabric Godown (Unit 1–4)',
  cutting: 'Cutting & Catalogs',
  vendor_ops: 'Vendor Ops (Emb · Prt · Sth)',
  qc_packing: 'QC (Adas) & Packing',
  vendor_ledger: 'Vendor Missing-Piece Ledger',
  team: 'Team Privileges & Vendors',
};

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [staffDoc, setStaffDoc] = useState<StaffAccess | null>(null);
  const [permLoading, setPermLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');

  // Live synced Firestore state (only populated for authorized collections)
  const [liveFabricRolls, setLiveFabricRolls] = useState<FabricRoll[]>([]);
  const [liveCatalogs, setLiveCatalogs] = useState<CatalogBatch[]>([]);
  const [liveLots, setLiveLots] = useState<ProductionLot[]>([]);
  const [liveVendorJobs, setLiveVendorJobs] = useState<VendorJob[]>([]);
  const [liveVendors, setLiveVendors] = useState<Vendor[]>([]);
  const [liveStaffAccess, setLiveStaffAccess] = useState<StaffAccess[]>([]);

  // Feedback states
  const [toast, setToast] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [showOpenBrowserLink, setShowOpenBrowserLink] = useState(
    isEmbeddedPreview()
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  const previewData = useMemo(() => buildSdsSampleDataset(MANAGER_EMAIL), []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  // Resolve permissions: while signed out, show interactive Manager Preview
  const perms: EffectivePermissions = useMemo(() => {
    if (!user) {
      return {
        isManager: true,
        isAuthorized: true,
        displayName: 'Preview Mode',
        email: '',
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
    return resolvePermissions(user.email, staffDoc);
  }, [user, staffDoc]);

  // Auth listener + Staff Privilege resolution + Privilege-scoped Firestore subscriptions
  useEffect(() => {
    let unsubCollections: (() => void) | null = null;
    let cancelled = false;

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      unsubCollections?.();
      unsubCollections = null;
      setUser(nextUser);
      setErrorBanner(null);

      if (!nextUser) {
        setStaffDoc(null);
        setLiveFabricRolls([]);
        setLiveCatalogs([]);
        setLiveLots([]);
        setLiveVendorJobs([]);
        setLiveVendors([]);
        setLiveStaffAccess([]);
        setAuthReady(true);
        setPermLoading(false);
        return;
      }

      setAuthNotice(null);
      setPermLoading(true);
      const fetchedStaff = await fetchOwnStaffAccess(nextUser.email || '');
      if (cancelled) return;
      setStaffDoc(fetchedStaff);
      setPermLoading(false);
      setAuthReady(true);

      const resolved = resolvePermissions(nextUser.email, fetchedStaff);
      if (!resolved.isAuthorized) return;

      // Auto-select first permitted tab for staff
      if (!resolved.canDashboard) {
        if (resolved.canFabric) setActiveTab('fabric');
        else if (resolved.canCutting) setActiveTab('cutting');
        else if (resolved.canVendorOps) setActiveTab('vendor_ops');
        else if (resolved.canQcPacking) setActiveTab('qc_packing');
        else if (resolved.canManageVendors) setActiveTab('team');
      }

      unsubCollections = subscribeAuthorizedCollections(resolved, {
        onFabricRolls: setLiveFabricRolls,
        onCatalogBatches: setLiveCatalogs,
        onLots: setLiveLots,
        onVendorJobs: setLiveVendorJobs,
        onVendors: setLiveVendors,
        onStaffAccess: setLiveStaffAccess,
        onError: (err) => setErrorBanner(err.message),
      });
    });

    return () => {
      cancelled = true;
      unsubCollections?.();
      unsubAuth();
    };
  }, []);

  // Apply unit scope filter if a staff member is restricted to one Unit
  const rawFabricRolls = user ? liveFabricRolls : previewData.fabricRolls;
  const rawCatalogs = user ? liveCatalogs : previewData.catalogBatches;
  const rawLots = user ? liveLots : previewData.lots;
  const rawVendorJobs = user ? liveVendorJobs : previewData.vendorJobs;
  const vendors = user ? liveVendors : previewData.vendors;
  const staffAccess = user ? liveStaffAccess : previewData.staffAccess;

  const fabricRolls = useMemo(() => {
    if (perms.unitScope === 'All Units') return rawFabricRolls;
    return rawFabricRolls.filter((r) => r.unit === perms.unitScope);
  }, [rawFabricRolls, perms.unitScope]);

  const catalogBatches = useMemo(() => {
    if (perms.unitScope === 'All Units') return rawCatalogs;
    return rawCatalogs.filter((c) => c.cuttingUnit === perms.unitScope);
  }, [rawCatalogs, perms.unitScope]);

  const lots = useMemo(() => {
    if (perms.unitScope === 'All Units') return rawLots;
    return rawLots.filter((l) => l.cuttingUnit === perms.unitScope);
  }, [rawLots, perms.unitScope]);

  const vendorJobs = useMemo(() => {
    if (perms.unitScope === 'All Units') return rawVendorJobs;
    const allowedLotIds = new Set(lots.map((l) => l.id));
    return rawVendorJobs.filter((j) => allowedLotIds.has(j.lotId));
  }, [rawVendorJobs, lots, perms.unitScope]);

  const defaultUnit: FactoryUnit =
    perms.unitScope === 'All Units' ? 'Unit 1' : perms.unitScope;

  const ensureSignedIn = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    const res = await signInWithGoogleAccount();
    if (res.needsExternalBrowser) setShowOpenBrowserLink(true);
    if (res.errorMessage) setAuthNotice(res.errorMessage);
    if (res.user) {
      setAuthNotice(null);
      showToast(`Signed in as ${res.user.displayName || res.user.email}`);
    }
    return res.user;
  };

  const withSave = async (fn: () => Promise<void>, successMsg: string) => {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setSaving(true);
    try {
      await fn();
      showToast(successMsg);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSampleData = async () => {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setIsSeeding(true);
    try {
      await seedSdsSampleWorkspace(activeUser.email || MANAGER_EMAIL);
      showToast('Sample SDS garments data loaded (Cat 1001–1008 + Vendors)');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSeeding(false);
    }
  };

  const pendingMissingCount = useMemo(
    () =>
      vendorJobs
        .filter((j) => j.missingPieces > 0 && j.debitStatus === 'pending')
        .reduce((s, j) => s + j.missingPieces, 0),
    [vendorJobs]
  );

  const atVendorCount = useMemo(
    () => vendorJobs.filter((j) => j.status === 'at_vendor').length,
    [vendorJobs]
  );

  const navItems = useMemo(() => {
    const items: {
      id: AppTab;
      label: string;
      shortLabel: string;
      icon: React.ReactNode;
      badge?: number;
      badgeAlert?: boolean;
    }[] = [];

    if (perms.canDashboard) {
      items.push({
        id: 'dashboard',
        label: 'Dashboard',
        shortLabel: 'Home',
        icon: <BarChart3 size={18} />,
      });
    }
    if (perms.canFabric) {
      items.push({
        id: 'fabric',
        label: 'Fabric Godown',
        shortLabel: 'Fabric',
        icon: <Boxes size={18} />,
        badge: fabricRolls.filter((r) => r.remainingKg > 0).length || undefined,
      });
    }
    if (perms.canCutting) {
      items.push({
        id: 'cutting',
        label: 'Cutting & Catalogs',
        shortLabel: 'Cutting',
        icon: <Scissors size={18} />,
      });
    }
    if (perms.canVendorOps) {
      items.push({
        id: 'vendor_ops',
        label: 'Vendor Operations',
        shortLabel: 'Vendors',
        icon: <Building2 size={18} />,
        badge: atVendorCount || undefined,
        badgeAlert: atVendorCount > 0,
      });
    }
    if (perms.canQcPacking) {
      items.push({
        id: 'qc_packing',
        label: 'QC & Packing',
        shortLabel: 'QC/Pack',
        icon: <PackageCheck size={18} />,
      });
    }
    if (perms.canVendorLedger) {
      items.push({
        id: 'vendor_ledger',
        label: 'Missing Debit Ledger',
        shortLabel: 'Debits',
        icon: <ShieldAlert size={18} />,
        badge: pendingMissingCount || undefined,
        badgeAlert: pendingMissingCount > 0,
      });
    }
    if (perms.canManageTeam || perms.canManageVendors) {
      items.push({
        id: 'team',
        label: perms.canManageTeam ? 'Team & Vendors' : 'Vendors Directory',
        shortLabel: perms.canManageTeam ? 'Team' : 'Vendors',
        icon: perms.canManageTeam ? <Shield size={18} /> : <Building2 size={18} />,
      });
    }
    return items;
  }, [perms, fabricRolls, atVendorCount, pendingMissingCount]);

  const isManagerEmpty =
    Boolean(user) &&
    perms.isManager &&
    liveFabricRolls.length === 0 &&
    liveLots.length === 0;

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand-lockup">
          <div className="brand-mark">SDS</div>
          <div>
            <div className="brand-title">SDS garments</div>
            <div className="brand-sub">
              {user
                ? perms.isManager
                  ? 'Manager · All Units'
                  : `${perms.displayName}`
                : 'Fabric → Dispatch Ops'}
            </div>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge != null && item.badge > 0 && (
                <span className={`nav-badge ${item.badgeAlert ? 'alert' : ''}`}>
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          {user ? (
            <>
              <div className="user-pill">
                <div className="user-avatar">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt={user.displayName || 'User'} />
                  ) : (
                    (user.displayName || user.email || 'S')
                      .slice(0, 1)
                      .toUpperCase()
                  )}
                </div>
                <div className="user-meta">
                  <div className="user-name">
                    {perms.isManager ? 'Manager (Admin)' : perms.displayName}
                  </div>
                  <div className="user-email">{user.email}</div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{
                  color: 'rgba(255,255,255,0.75)',
                  justifyContent: 'flex-start',
                }}
                onClick={() => signOutAccount()}
              >
                <LogOut size={15} /> Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => ensureSignedIn()}
            >
              <LogIn size={16} /> Sign in with Google
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <div className="mobile-brand">
              <div
                className="brand-mark"
                style={{ width: '32px', height: '32px', fontSize: '10.5px' }}
              >
                SDS
              </div>
            </div>
            <h1 className="page-title">
              {user && !perms.isAuthorized
                ? 'Access Pending'
                : TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div className="topbar-actions">
            {user ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => signOutAccount()}
              >
                <LogOut size={14} /> Sign Out
              </button>
            ) : (
              authReady && (
                <button
                  type="button"
                  className="btn btn-dark btn-sm"
                  onClick={() => ensureSignedIn()}
                >
                  <LogIn size={14} /> Sign In
                </button>
              )
            )}
          </div>
        </header>

        <main className="page-container">
          {authReady && !user && (
            <div className="sync-banner">
              <div className="sync-banner-copy">
                <div className="sync-banner-title">
                  Interactive Preview · SDS garments (Cat 1001–1008 Sample)
                </div>
                <div className="sync-banner-sub">
                  Sign in with Google as Manager or an approved Staff In-Charge
                  to record live factory data.
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => ensureSignedIn()}
                >
                  <LogIn size={14} /> Sign in with Google
                </button>
                {showOpenBrowserLink && (
                  <a
                    href={getStandaloneUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    <ExternalLink size={14} /> Open in Browser
                  </a>
                )}
              </div>
            </div>
          )}

          {isManagerEmpty && (
            <div className="sync-banner">
              <div className="sync-banner-copy">
                <div className="sync-banner-title">
                  Welcome, Manager — Your SDS garments workspace is ready
                </div>
                <div className="sync-banner-sub">
                  Start receiving fabric directly in Fabric Godown, or load the
                  sample Cat 1001–1008 dataset to explore all dashboards &amp;
                  ledgers.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={isSeeding}
                onClick={handleLoadSampleData}
              >
                {isSeeding ? 'Loading...' : 'Load Sample SDS Data'}
              </button>
            </div>
          )}

          {authNotice && (
            <div className="alert-banner" role="alert">
              <span>{authNotice}</span>
              <a
                href={getStandaloneUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                <ExternalLink size={14} /> Open in Browser to Sign In
              </a>
            </div>
          )}

          {errorBanner && (
            <div className="alert-banner" role="alert">
              <span style={{ wordBreak: 'break-word' }}>{errorBanner}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setErrorBanner(null)}
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Unauthorized Staff Holding Screen */}
          {user && !permLoading && !perms.isAuthorized ? (
            <div className="card empty-state" style={{ padding: '48px 24px' }}>
              <Lock size={34} color="var(--accent-copper)" />
              <h2 style={{ margin: 0 }}>Manager Approval Required</h2>
              <p style={{ maxWidth: '460px', margin: 0, fontSize: '14px' }}>
                You are signed in as{' '}
                <strong className="mono">{user.email}</strong>. Ask the SDS
                garments Manager to add this email under{' '}
                <strong>Team &amp; Setup</strong> and assign your section
                privileges (Fabric Godown, Cutting, Vendor Operations, or QC
                &amp; Packing).
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => signOutAccount()}
              >
                Sign Out &amp; Switch Account
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && perms.canDashboard && (
                <ManagerDashboardView
                  fabricRolls={fabricRolls}
                  lots={lots}
                  vendorJobs={vendorJobs}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'fabric' && perms.canFabric && (
                <FabricGodownView
                  fabricRolls={fabricRolls}
                  suppliers={vendors.filter(
                    (v) => v.vendorType === 'fabric_supplier'
                  )}
                  canViewCosts={perms.canViewCosts}
                  isManager={perms.isManager}
                  defaultUnit={defaultUnit}
                  userEmail={(user?.email || MANAGER_EMAIL).toLowerCase()}
                  saving={saving}
                  onCreateRollBatch={async (items, photo) =>
                    withSave(
                      async () => {
                        await createFabricRollBatch(items, photo);
                      },
                      items.length === 1
                        ? `Received ${items[0].fabricSerialNo} (${items[0].color} · ${items[0].receivedKg} kg)`
                        : `Received fabric batch: ${items.length} colors (${items.reduce((s, r) => s + r.receivedKg, 0).toLocaleString('en-IN')} kg)`
                    )
                  }
                  onDeleteRoll={async (roll) => {
                    if (!window.confirm(`Delete ${roll.fabricSerialNo}?`)) return;
                    await withSave(
                      () => deleteFabricRoll(roll.id),
                      `Deleted ${roll.fabricSerialNo}`
                    );
                  }}
                />
              )}

              {activeTab === 'cutting' && perms.canCutting && (
                <CuttingView
                  fabricRolls={fabricRolls}
                  catalogBatches={catalogBatches}
                  lots={lots}
                  defaultUnit={defaultUnit}
                  userEmail={(user?.email || MANAGER_EMAIL).toLowerCase()}
                  saving={saving}
                  onCreateCatalogBatch={async (params) =>
                    withSave(
                      async () => {
                        await createCatalogBatchWithLots(params);
                      },
                      `Created Catalog Batch (${params.colorEntries.length} lots)`
                    )
                  }
                  onUpdateCutSizes={async (lot, sizes) =>
                    withSave(
                      () => updateLotCuttingCounts(lot, sizes),
                      `Updated cut counts for Lot ${lot.lotNo}`
                    )
                  }
                />
              )}

              {activeTab === 'vendor_ops' && perms.canVendorOps && (
                <VendorOpsView
                  lots={lots}
                  vendorJobs={vendorJobs}
                  vendors={vendors}
                  defaultUnit={defaultUnit}
                  userEmail={(user?.email || MANAGER_EMAIL).toLowerCase()}
                  saving={saving}
                  onDispatchToVendor={async (params) =>
                    withSave(
                      async () => {
                        await dispatchLotToVendor(params);
                      },
                      `Sent Lot ${params.lot.lotNo} to ${params.vendor.name}`
                    )
                  }
                  onTransferDirect={async (params) =>
                    withSave(
                      async () => {
                        await transferVendorJobDirect(params);
                      },
                      `Transferred Lot ${params.lot.lotNo} → ${params.nextVendor.name}`
                    )
                  }
                  onReceiveAtUnit={async (params) =>
                    withSave(
                      () => receiveVendorJobAtUnit(params),
                      `Received Lot ${params.lot.lotNo} into ${params.returnedUnit}`
                    )
                  }
                />
              )}

              {activeTab === 'qc_packing' && perms.canQcPacking && (
                <QcPackingView
                  lots={lots}
                  saving={saving}
                  onSaveQcAndPacking={async (params) =>
                    withSave(
                      () => saveQcAndPacking(params),
                      params.markDispatched
                        ? `Dispatched Lot ${params.lot.lotNo}`
                        : `Saved QC & Packing for Lot ${params.lot.lotNo}`
                    )
                  }
                />
              )}

              {activeTab === 'vendor_ledger' && perms.canVendorLedger && (
                <VendorLedgerView
                  vendors={vendors}
                  vendorJobs={vendorJobs}
                  saving={saving}
                  onSettleDebits={async (ids, dt) =>
                    withSave(
                      () => settleVendorDebitJobs(ids, dt),
                      `Marked ${ids.length} shortage(s) as settled`
                    )
                  }
                />
              )}

              {activeTab === 'team' &&
                (perms.canManageTeam || perms.canManageVendors) && (
                <TeamAccessView
                  staffAccess={staffAccess}
                  vendors={vendors}
                  canManageTeam={perms.canManageTeam}
                  isPrimaryOwner={
                    !user ||
                    (user.email || '').trim().toLowerCase() === MANAGER_EMAIL
                  }
                  saving={saving}
                  isSeeding={isSeeding}
                  onSaveStaff={async (data, isExisting, created) =>
                    withSave(
                      () => saveStaffAccess(data, isExisting, created),
                      `Saved privileges for ${data.email}`
                    )
                  }
                  onDeleteStaff={async (st) => {
                    if (!window.confirm(`Revoke access for ${st.email}?`)) return;
                    await withSave(
                      () => deleteStaffAccess(st.id),
                      `Revoked access for ${st.email}`
                    );
                  }}
                  onSaveVendor={async (data, existingId) =>
                    withSave(
                      () => saveVendor(data, existingId),
                      `Saved vendor ${data.name}`
                    )
                  }
                  onDeleteVendor={async (vn) => {
                    if (!window.confirm(`Delete vendor ${vn.name}?`)) return;
                    await withSave(
                      () => deleteVendorRecord(vn.id),
                      `Removed ${vn.name}`
                    );
                  }}
                  onLoadSampleData={handleLoadSampleData}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav (only shows permitted tabs!) */}
      {navItems.length > 0 && (
        <nav
          className="bottom-nav"
          style={{
            gridTemplateColumns: `repeat(${Math.min(7, navItems.length)}, 1fr)`,
          }}
          aria-label="Mobile navigation"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`bottom-nav-btn ${
                activeTab === item.id ? 'active' : ''
              }`}
              onClick={() => setActiveTab(item.id)}
            >
              {item.icon}
              <span>{item.shortLabel}</span>
            </button>
          ))}
        </nav>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};
