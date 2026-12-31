import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowRightLeft,
  BarChart3,
  Boxes,
  Building2,
  ExternalLink,
  Layers,
  LogIn,
  LogOut,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { buildPreviewDataset } from './config/defaultWorkflow';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { LotsView } from './components/LotsView';
import {
  LotModal,
  MaterialModal,
  MovementModal,
  StageModal,
  VendorModal,
} from './components/Modals';
import { MovementsView } from './components/MovementsView';
import { VendorsView } from './components/VendorsView';
import { WorkflowSettingsView } from './components/WorkflowSettingsView';
import {
  auth,
  getStandaloneUrl,
  isEmbeddedPreview,
  signInWithGoogleAccount,
  signOutAccount,
} from './lib/firebase';
import {
  completeVendorChallan,
  createLot,
  createMaterial,
  createStage,
  createVendor,
  deleteLot,
  deleteMaterial,
  deleteMovement,
  deleteStage,
  deleteVendor,
  logMovementAndSyncLot,
  seedDefaultStagesOnly,
  seedFullSampleFactory,
  subscribeFactoryData,
  updateLot,
  updateMaterial,
  updateStage,
  updateVendor,
} from './services/firestoreService';
import type {
  AppTab,
  MaterialItem,
  MovementRecord,
  ProductionLot,
  Vendor,
  WorkflowStage,
} from './types/domain';

const TAB_TITLES: Record<AppTab, string> = {
  dashboard: 'Operations Dashboard',
  lots: 'Production Lots',
  movements: 'Floor & Vendor Challans',
  vendors: 'Outside Vendors',
  inventory: 'Yarn & Fabric Stock',
  workflow: 'Workflow & Settings',
};

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');

  // Live synced collections (populated ONLY when signed in)
  const [liveStages, setLiveStages] = useState<WorkflowStage[]>([]);
  const [liveVendors, setLiveVendors] = useState<Vendor[]>([]);
  const [liveMaterials, setLiveMaterials] = useState<MaterialItem[]>([]);
  const [liveLots, setLiveLots] = useState<ProductionLot[]>([]);
  const [liveMovements, setLiveMovements] = useState<MovementRecord[]>([]);

  // UI feedback states
  const [toast, setToast] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [showOpenBrowserLink, setShowOpenBrowserLink] = useState(
    isEmbeddedPreview()
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  // Modal states
  const [lotModal, setLotModal] = useState<{
    open: boolean;
    editing?: ProductionLot | null;
  }>({ open: false });
  const [moveModal, setMoveModal] = useState<{
    open: boolean;
    lot?: ProductionLot | null;
  }>({ open: false });
  const [vendorModal, setVendorModal] = useState<{
    open: boolean;
    editing?: Vendor | null;
  }>({ open: false });
  const [materialModal, setMaterialModal] = useState<{
    open: boolean;
    editing?: MaterialItem | null;
  }>({ open: false });
  const [stageModal, setStageModal] = useState<{
    open: boolean;
    editing?: WorkflowStage | null;
  }>({ open: false });

  // Preview dataset shown while signed out so the manager can explore immediately
  const previewData = useMemo(() => buildPreviewDataset('preview'), []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  useEffect(() => {
    let unsubData: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      unsubData?.();
      unsubData = null;
      setUser(nextUser);
      setAuthReady(true);
      setErrorBanner(null);

      if (!nextUser) {
        setLiveStages([]);
        setLiveVendors([]);
        setLiveMaterials([]);
        setLiveLots([]);
        setLiveMovements([]);
        return;
      }

      setAuthNotice(null);
      unsubData = subscribeFactoryData(nextUser.uid, {
        onStages: setLiveStages,
        onVendors: setLiveVendors,
        onMaterials: setLiveMaterials,
        onLots: setLiveLots,
        onMovements: setLiveMovements,
        onError: (err) => setErrorBanner(err.message),
      });
    });

    return () => {
      unsubData?.();
      unsubAuth();
    };
  }, []);

  const stages = user ? liveStages : previewData.stages;
  const vendors = user ? liveVendors : previewData.vendors;
  const materials = user ? liveMaterials : previewData.materials;
  const lots = user ? liveLots : previewData.lots;
  const movements = user ? liveMovements : previewData.movements;

  const openChallanCount = useMemo(
    () =>
      movements.filter(
        (m) => m.direction === 'outward_vendor' && m.status === 'open'
      ).length,
    [movements]
  );

  const ensureSignedInUser = async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    const res = await signInWithGoogleAccount();
    if (res.needsExternalBrowser) {
      setShowOpenBrowserLink(true);
    }
    if (res.errorMessage) {
      setAuthNotice(res.errorMessage);
    }
    if (res.user) {
      setAuthNotice(null);
      showToast(`Signed in as ${res.user.displayName || res.user.email}`);
    }
    return res.user;
  };

  const handleSignInClick = async () => {
    await ensureSignedInUser();
  };

  const handleSignOutClick = async () => {
    await signOutAccount();
    showToast('Signed out');
  };

  const handleLoadDefaultStages = async () => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser) return;
    setIsSeeding(true);
    try {
      await seedDefaultStagesOnly(activeUser.uid);
      showToast('Loaded 11 default T-shirt manufacturing stages');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSeeding(false);
    }
  };

  const handleLoadSampleFactory = async () => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser) return;
    setIsSeeding(true);
    try {
      await seedFullSampleFactory(activeUser.uid);
      showToast('Sample factory lots, vendors & trend history loaded');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSeeding(false);
    }
  };

  /* CRUD Handlers (deferred Google Sign-In on save) */
  const handleSaveLot = async (
    payload: Omit<ProductionLot, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser) return;
    setSaving(true);
    try {
      if (existingId && user) {
        await updateLot(existingId, payload);
        showToast(`Updated ${payload.lotCode}`);
      } else {
        await createLot(activeUser.uid, payload);
        showToast(`Created ${payload.lotCode}`);
      }
      setLotModal({ open: false });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLot = async (lot: ProductionLot) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser || !user) return;
    if (!window.confirm(`Delete lot ${lot.lotCode} (${lot.styleName})?`)) return;
    try {
      await deleteLot(lot.id);
      showToast(`Deleted ${lot.lotCode}`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveMovement = async (
    payload: Omit<MovementRecord, 'id' | 'ownerId' | 'createdAt'>,
    targetLot?: ProductionLot
  ) => {
    const wasSignedOut = !user;
    const activeUser = await ensureSignedInUser();
    if (!activeUser) return;
    setSaving(true);
    try {
      let resolvedPayload = payload;
      let resolvedLot = wasSignedOut ? undefined : targetLot;

      if (wasSignedOut && targetLot) {
        const {
          id: _previewId,
          ownerId: _previewOwner,
          createdAt: _previewCreated,
          updatedAt: _previewUpdated,
          ...lotSeed
        } = targetLot;
        const createdLotId = await createLot(activeUser.uid, lotSeed);
        resolvedPayload = {
          ...payload,
          lotId: createdLotId,
        };
        resolvedLot = {
          ...targetLot,
          id: createdLotId,
          ownerId: activeUser.uid,
        };
      }

      await logMovementAndSyncLot(activeUser.uid, resolvedPayload, resolvedLot);
      showToast(`Logged ${resolvedPayload.stageName} for ${resolvedPayload.lotCode}`);
      setMoveModal({ open: false });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleMarkChallanComplete = async (mv: MovementRecord) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser || !user) return;
    const lot = lots.find((l) => l.id === mv.lotId);
    try {
      await completeVendorChallan(mv.id, lot);
      showToast(`Marked challan ${mv.challanNo || mv.lotCode} received`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteMovement = async (mv: MovementRecord) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser || !user) return;
    if (!window.confirm(`Delete movement ${mv.challanNo || mv.lotCode}?`)) return;
    try {
      await deleteMovement(mv.id);
      showToast('Movement entry deleted');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveVendor = async (
    payload: Omit<Vendor, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser) return;
    setSaving(true);
    try {
      if (existingId && user) {
        await updateVendor(existingId, payload);
        showToast(`Updated ${payload.name}`);
      } else {
        await createVendor(activeUser.uid, payload);
        showToast(`Added vendor ${payload.name}`);
      }
      setVendorModal({ open: false });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVendor = async (vn: Vendor) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser || !user) return;
    if (!window.confirm(`Remove vendor ${vn.name}?`)) return;
    try {
      await deleteVendor(vn.id);
      showToast(`Removed ${vn.name}`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveMaterial = async (
    payload: Omit<MaterialItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser) return;
    setSaving(true);
    try {
      if (existingId && user) {
        await updateMaterial(existingId, payload);
        showToast(`Updated ${payload.name}`);
      } else {
        await createMaterial(activeUser.uid, payload);
        showToast(`Added ${payload.name}`);
      }
      setMaterialModal({ open: false });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustStock = async (item: MaterialItem, deltaKg: number) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser || !user) return;
    const nextKg = Math.max(0, Number((item.stockKg + deltaKg).toFixed(1)));
    try {
      await updateMaterial(item.id, { stockKg: nextKg });
      showToast(
        `${item.name}: ${deltaKg > 0 ? '+' : ''}${deltaKg} kg → ${nextKg} kg`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteMaterial = async (item: MaterialItem) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser || !user) return;
    if (!window.confirm(`Delete material ${item.name}?`)) return;
    try {
      await deleteMaterial(item.id);
      showToast(`Deleted ${item.name}`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveStage = async (
    payload: Omit<WorkflowStage, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser) return;
    setSaving(true);
    try {
      if (existingId && user) {
        await updateStage(existingId, payload);
        showToast(`Updated stage ${payload.name}`);
      } else {
        await createStage(activeUser.uid, payload);
        showToast(`Added stage ${payload.name}`);
      }
      setStageModal({ open: false });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReorderStage = async (
    stage: WorkflowStage,
    direction: 'up' | 'down'
  ) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser || !user) return;
    const sorted = [...stages].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((s) => s.id === stage.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    const other = sorted[swapIdx];
    try {
      await Promise.all([
        updateStage(stage.id, { order: other.order }),
        updateStage(other.id, { order: stage.order }),
      ]);
      showToast(`Reordered ${stage.name}`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleStageActive = async (stage: WorkflowStage) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser || !user) return;
    try {
      await updateStage(stage.id, { isActive: !stage.isActive });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteStage = async (stage: WorkflowStage) => {
    const activeUser = await ensureSignedInUser();
    if (!activeUser || !user) return;
    if (!window.confirm(`Remove workflow stage ${stage.name}?`)) return;
    try {
      await deleteStage(stage.id);
      showToast(`Removed stage ${stage.name}`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const navItems: {
    id: AppTab;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    badge?: number;
    badgeAlert?: boolean;
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      shortLabel: 'Trends',
      icon: <BarChart3 size={18} />,
    },
    {
      id: 'lots',
      label: 'Production Lots',
      shortLabel: 'Lots',
      icon: <Layers size={18} />,
      badge: lots.filter(
        (l) => l.status !== 'dispatched' && l.status !== 'completed'
      ).length,
    },
    {
      id: 'movements',
      label: 'Moves & Challans',
      shortLabel: 'Moves',
      icon: <ArrowRightLeft size={18} />,
      badge: openChallanCount || undefined,
      badgeAlert: openChallanCount > 0,
    },
    {
      id: 'vendors',
      label: 'Outside Vendors',
      shortLabel: 'Vendors',
      icon: <Building2 size={18} />,
      badge: vendors.length || undefined,
    },
    {
      id: 'inventory',
      label: 'Yarn & Fabric',
      shortLabel: 'Stock',
      icon: <Boxes size={18} />,
    },
    {
      id: 'workflow',
      label: 'Workflow & Setup',
      shortLabel: 'Setup',
      icon: <SlidersHorizontal size={18} />,
    },
  ];

  const isSignedInEmpty =
    Boolean(user) &&
    liveStages.length === 0 &&
    liveLots.length === 0 &&
    liveMovements.length === 0;

  return (
    <div className="app-shell">
      {/* Desktop Left Sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand-lockup">
          <div className="brand-mark">SDS</div>
          <div>
            <div className="brand-title">SDS garments</div>
            <div className="brand-sub">T-Shirt Ops Manager</div>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => (
            <button
              key={item.id}
              id={`nav-${item.id}`}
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
                    (user.displayName || user.email || 'M')
                      .slice(0, 1)
                      .toUpperCase()
                  )}
                </div>
                <div className="user-meta">
                  <div className="user-name">
                    {user.displayName || 'Factory Manager'}
                  </div>
                  <div className="user-email">{user.email}</div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: 'rgba(255,255,255,0.75)', justifyContent: 'flex-start' }}
                onClick={handleSignOutClick}
              >
                <LogOut size={15} /> Sign Out
              </button>
            </>
          ) : (
            <button
              id="btn-sidebar-signin"
              type="button"
              className="btn btn-primary"
              onClick={handleSignInClick}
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
            <h1 className="page-title">{TAB_TITLES[activeTab]}</h1>
          </div>

          <div className="topbar-actions">
            <button
              id="btn-topbar-move"
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setMoveModal({ open: true, lot: null })}
            >
              <Plus size={15} /> Log Move
            </button>
            {!user && authReady && (
              <button
                id="btn-topbar-signin"
                type="button"
                className="btn btn-dark btn-sm"
                onClick={handleSignInClick}
              >
                <LogIn size={14} /> Sign In
              </button>
            )}
          </div>
        </header>

        <main className="page-container">
          {/* Preview Mode Banner (when signed out) */}
          {authReady && !user && (
            <div className="sync-banner">
              <div className="sync-banner-copy">
                <div className="sync-banner-title">
                  Interactive Preview · Sample T-Shirt Factory Data
                </div>
                <div className="sync-banner-sub">
                  Sign in with Google to save your own lots, outside vendor
                  challans, and yarn/fabric stock across phone and desktop.
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSignInClick}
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
                    <ExternalLink size={14} /> Open in Browser to Sign In
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Signed-in Empty Workspace Onboarding Banner */}
          {isSignedInEmpty && (
            <div className="sync-banner">
              <div className="sync-banner-copy">
                <div className="sync-banner-title">
                  Welcome to your factory workspace
                </div>
                <div className="sync-banner-sub">
                  Start clean with the 11 standard Yarn/Fabric → Dispatch stages,
                  or load sample factory records to explore all trend charts.
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleLoadDefaultStages}
                  disabled={isSeeding}
                >
                  Start Clean (11 Stages)
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleLoadSampleFactory}
                  disabled={isSeeding}
                >
                  Load Sample Factory Data
                </button>
              </div>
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

          {/* Active Page View */}
          {activeTab === 'dashboard' && (
            <DashboardView
              stages={stages}
              lots={lots}
              movements={movements}
              materials={materials}
              onNavigate={setActiveTab}
              onQuickLogMove={(lot) => setMoveModal({ open: true, lot })}
              onQuickNewLot={() => setLotModal({ open: true, editing: null })}
            />
          )}

          {activeTab === 'lots' && (
            <LotsView
              lots={lots}
              stages={stages}
              movements={movements}
              onNewLot={() => setLotModal({ open: true, editing: null })}
              onEditLot={(lot) => setLotModal({ open: true, editing: lot })}
              onDeleteLot={handleDeleteLot}
              onLogMoveForLot={(lot) => setMoveModal({ open: true, lot })}
            />
          )}

          {activeTab === 'movements' && (
            <MovementsView
              movements={movements}
              onLogMovement={() => setMoveModal({ open: true, lot: null })}
              onMarkChallanComplete={handleMarkChallanComplete}
              onDeleteMovement={handleDeleteMovement}
            />
          )}

          {activeTab === 'vendors' && (
            <VendorsView
              vendors={vendors}
              movements={movements}
              onAddVendor={() => setVendorModal({ open: true, editing: null })}
              onEditVendor={(vn) => setVendorModal({ open: true, editing: vn })}
              onDeleteVendor={handleDeleteVendor}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryView
              materials={materials}
              onAddMaterial={() =>
                setMaterialModal({ open: true, editing: null })
              }
              onEditMaterial={(mt) =>
                setMaterialModal({ open: true, editing: mt })
              }
              onDeleteMaterial={handleDeleteMaterial}
              onAdjustStock={handleAdjustStock}
            />
          )}

          {activeTab === 'workflow' && (
            <WorkflowSettingsView
              stages={stages}
              lots={lots}
              vendors={vendors}
              materials={materials}
              movements={movements}
              isSignedIn={Boolean(user)}
              isSeeding={isSeeding}
              onAddStage={() => setStageModal({ open: true, editing: null })}
              onEditStage={(st) => setStageModal({ open: true, editing: st })}
              onDeleteStage={handleDeleteStage}
              onReorderStage={handleReorderStage}
              onToggleStageActive={handleToggleStageActive}
              onLoadDefaultStages={handleLoadDefaultStages}
              onLoadSampleFactory={handleLoadSampleFactory}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="bottom-nav" aria-label="Mobile navigation">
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

      {/* Modals / Bottom Sheets */}
      {lotModal.open && (
        <LotModal
          initial={lotModal.editing}
          stages={stages}
          vendors={vendors}
          saving={saving}
          onClose={() => setLotModal({ open: false })}
          onSave={handleSaveLot}
        />
      )}

      {moveModal.open && (
        <MovementModal
          preselectedLot={moveModal.lot}
          lots={lots}
          stages={stages}
          vendors={vendors}
          saving={saving}
          onClose={() => setMoveModal({ open: false })}
          onSave={handleSaveMovement}
        />
      )}

      {vendorModal.open && (
        <VendorModal
          initial={vendorModal.editing}
          saving={saving}
          onClose={() => setVendorModal({ open: false })}
          onSave={handleSaveVendor}
        />
      )}

      {materialModal.open && (
        <MaterialModal
          initial={materialModal.editing}
          saving={saving}
          onClose={() => setMaterialModal({ open: false })}
          onSave={handleSaveMaterial}
        />
      )}

      {stageModal.open && (
        <StageModal
          initial={stageModal.editing}
          nextOrder={
            stages.length > 0
              ? Math.max(...stages.map((s) => s.order)) + 1
              : 1
          }
          saving={saving}
          onClose={() => setStageModal({ open: false })}
          onSave={handleSaveStage}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};
