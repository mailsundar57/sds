import React, { useState } from 'react';
import {
  Building2,
  Database,
  Edit3,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  FACTORY_UNITS,
  type StaffAccess,
  type UnitScope,
  type Vendor,
  type VendorType,
} from '../types/domain';

interface TeamAccessViewProps {
  staffAccess: StaffAccess[];
  vendors: Vendor[];
  canManageTeam: boolean;
  isPrimaryOwner: boolean;
  saving: boolean;
  isSeeding: boolean;
  onSaveStaff: (
    data: Omit<StaffAccess, 'id' | 'createdAt' | 'updatedAt'>,
    isExisting: boolean,
    existingCreatedAt?: string
  ) => Promise<void>;
  onDeleteStaff: (staff: StaffAccess) => Promise<void>;
  onSaveVendor: (
    data: Omit<Vendor, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDeleteVendor: (vendor: Vendor) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
}

const VENDOR_TYPE_LABELS: Record<VendorType, string> = {
  fabric_supplier: 'Fabric Supplier',
  stitching_section: 'Stitching Section',
  embroidery: 'Embroidery Vendor',
  printing: 'Printing Vendor',
};

export const TeamAccessView: React.FC<TeamAccessViewProps> = ({
  staffAccess,
  vendors,
  canManageTeam,
  isPrimaryOwner,
  saving,
  isSeeding,
  onSaveStaff,
  onDeleteStaff,
  onSaveVendor,
  onDeleteVendor,
  onLoadSampleData,
}) => {
  // Staff modal state
  const [staffModal, setStaffModal] = useState<{
    open: boolean;
    editing?: StaffAccess | null;
  }>({ open: false });
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [unitScope, setUnitScope] = useState<UnitScope>('All Units');
  const [isManager, setIsManager] = useState(false);
  const [canFabric, setCanFabric] = useState(false);
  const [canCutting, setCanCutting] = useState(false);
  const [canVendorOps, setCanVendorOps] = useState(false);
  const [canQcPacking, setCanQcPacking] = useState(false);
  const [canManageVendors, setCanManageVendors] = useState(false);
  const [canViewCosts, setCanViewCosts] = useState(false);
  const [isActive, setIsActive] = useState(true);

  // Vendor modal state
  const [vendorModal, setVendorModal] = useState<{
    open: boolean;
    editing?: Vendor | null;
  }>({ open: false });
  const [vName, setVName] = useState('');
  const [vType, setVType] = useState<VendorType>('stitching_section');
  const [vContact, setVContact] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vLocation, setVLocation] = useState('');
  const [vDebitRate, setVDebitRate] = useState('220');
  const [vNotes, setVNotes] = useState('');

  const openStaffForm = (editing?: StaffAccess | null) => {
    setEmail(editing?.email || '');
    setDisplayName(editing?.displayName || '');
    setUnitScope(editing?.unitScope || 'All Units');
    setIsManager(editing?.isManager ?? false);
    setCanFabric(editing?.canFabric ?? false);
    setCanCutting(editing?.canCutting ?? false);
    setCanVendorOps(editing?.canVendorOps ?? false);
    setCanQcPacking(editing?.canQcPacking ?? false);
    setCanManageVendors(editing?.canManageVendors ?? false);
    setCanViewCosts(editing?.canViewCosts ?? false);
    setIsActive(editing?.isActive ?? true);
    setStaffModal({ open: true, editing });
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) return;
    const managerFlag = isPrimaryOwner ? isManager : false;
    await onSaveStaff(
      {
        email: cleaned,
        displayName: displayName.trim().slice(0, 80) || cleaned,
        unitScope: managerFlag ? 'All Units' : unitScope,
        isManager: managerFlag,
        canFabric: managerFlag ? true : canFabric,
        canCutting: managerFlag ? true : canCutting,
        canVendorOps: managerFlag ? true : canVendorOps,
        canQcPacking: managerFlag ? true : canQcPacking,
        canManageVendors: managerFlag ? true : canManageVendors,
        canViewCosts: managerFlag ? true : canViewCosts,
        isActive,
      },
      Boolean(staffModal.editing),
      staffModal.editing?.createdAt
    );
    setStaffModal({ open: false });
  };

  const openVendorForm = (editing?: Vendor | null) => {
    setVName(editing?.name || '');
    setVType(editing?.vendorType || 'stitching_section');
    setVContact(editing?.contactName || '');
    setVPhone(editing?.phone || '');
    setVLocation(editing?.location || '');
    setVDebitRate(String(editing?.debitRatePerPieceInr ?? 220));
    setVNotes(editing?.notes || '');
    setVendorModal({ open: true, editing });
  };

  const handleVendorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim()) return;
    await onSaveVendor(
      {
        name: vName.trim().slice(0, 120),
        vendorType: vType,
        contactName: vContact.trim().slice(0, 80),
        phone: vPhone.trim().slice(0, 30),
        location: vLocation.trim().slice(0, 120),
        debitRatePerPieceInr: Math.max(0, Number(vDebitRate) || 0),
        isActive: vendorModal.editing?.isActive ?? true,
        notes: vNotes.trim().slice(0, 400),
      },
      vendorModal.editing?.id
    );
    setVendorModal({ open: false });
  };

  return (
    <>
      {/* 1. Staff Privileges (RBAC) — Manager Only */}
      {canManageTeam && (
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Shield size={16} style={{ verticalAlign: '-2px', marginRight: '6px' }} />
              Staff Access &amp; Privileges (Manager Only)
            </h2>
            <p className="card-subtitle">
              Add each staff member&apos;s Google email and check only the sections
              they are allowed to view &amp; enter. Dashboard &amp; Vendor Debit
              Ledger remain Manager-only.
            </p>
          </div>
          <button
            id="btn-add-staff"
            type="button"
            className="btn btn-primary"
            onClick={() => openStaffForm(null)}
          >
            <UserPlus size={16} /> Add Staff Member
          </button>
        </div>

        {staffAccess.length === 0 ? (
          <div className="empty-state">
            <span>No staff emails added yet. Only you (Manager) have access.</span>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Staff Member</th>
                  <th>Unit Scope</th>
                  <th>Granted Privileges</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {staffAccess.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{s.displayName}</div>
                      <div className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {s.email}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-neutral">{s.unitScope}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                        {s.isManager && (
                          <span className="badge badge-copper">
                            Manager (Full Access)
                          </span>
                        )}
                        {s.canFabric && (
                          <span className="badge badge-blue">Fabric Godown</span>
                        )}
                        {s.canCutting && (
                          <span className="badge badge-amber">Cutting</span>
                        )}
                        {s.canVendorOps && (
                          <span className="badge badge-copper">
                            Vendor Ops (Emb/Prt/Sth)
                          </span>
                        )}
                        {s.canQcPacking && (
                          <span className="badge badge-green">QC &amp; Packing</span>
                        )}
                        {s.canManageVendors && !s.isManager && (
                          <span className="badge badge-blue">Manage Vendors</span>
                        )}
                        {s.canViewCosts && (
                          <span className="badge badge-neutral">Costs (₹)</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          s.isActive ? 'badge-green' : 'badge-red'
                        }`}
                      >
                        {s.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {(!s.isManager || isPrimaryOwner) && (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => openStaffForm(s)}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => onDeleteStaff(s)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      {/* 2. Vendors & Sections Directory */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Building2 size={16} style={{ verticalAlign: '-2px', marginRight: '6px' }} />
              Vendors &amp; Stitching Sections Directory ({vendors.length})
            </h2>
            <p className="card-subtitle">
              Manage Fabric Suppliers, Stitching Sections (A/B/C/D), Embroidery
              Vendors, and Printing Vendors
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {canManageTeam && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={isSeeding}
                onClick={onLoadSampleData}
              >
                <Database size={15} />{' '}
                {isSeeding ? 'Loading...' : 'Load Sample SDS Data'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openVendorForm(null)}
            >
              <Plus size={16} /> Add Vendor / Section
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Specialty</th>
                <th>Contact / Location</th>
                <th>Missing Debit Rate</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td style={{ fontWeight: 700 }}>{v.name}</td>
                  <td>
                    <span className="badge badge-neutral">
                      {VENDOR_TYPE_LABELS[v.vendorType]}
                    </span>
                  </td>
                  <td style={{ fontSize: '12.5px' }}>
                    {v.contactName || '—'} {v.phone ? `· ${v.phone}` : ''}
                    {v.location ? ` · ${v.location}` : ''}
                  </td>
                  <td className="mono">
                    {v.vendorType === 'fabric_supplier'
                      ? '—'
                      : `₹${v.debitRatePerPieceInr}/pc`}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => openVendorForm(v)}
                    >
                      <Edit3 size={15} />
                    </button>
                    {canManageTeam && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => onDeleteVendor(v)}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Staff Privilege Modal */}
      {staffModal.open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-sheet" onSubmit={handleStaffSubmit}>
            <div className="modal-header">
              <h2 className="modal-title">
                {staffModal.editing
                  ? 'Edit Staff Privileges'
                  : 'Grant Staff Access'}
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setStaffModal({ open: false })}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="stf-email">Staff Google Email *</label>
                  <input
                    id="stf-email"
                    type="email"
                    required
                    disabled={Boolean(staffModal.editing)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff.name@gmail.com"
                  />
                </div>
                <div className="field">
                  <label htmlFor="stf-name">Staff Name / Role Label *</label>
                  <input
                    id="stf-name"
                    required
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Karthik (Fabric In-Charge)"
                  />
                </div>
                <div className="field">
                  <label htmlFor="stf-unit">Unit Scope</label>
                  <select
                    id="stf-unit"
                    value={unitScope}
                    onChange={(e) => setUnitScope(e.target.value as UnitScope)}
                  >
                    <option value="All Units">All Units (1–4)</option>
                    {FACTORY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u} Only
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label>Allowed Sections (Check only what this person handles)</label>
                <div className="priv-check-list">
                  {isPrimaryOwner && (
                    <label className="priv-check-row">
                      <input
                        type="checkbox"
                        checked={isManager}
                        onChange={(e) => setIsManager(e.target.checked)}
                      />
                      <div>
                        <strong>Manager (Full Access &amp; Team Admin)</strong>
                        <div className="field-hint">
                          Full access to Dashboard, all departments, Vendor Ledger, and managing staff privileges
                        </div>
                      </div>
                    </label>
                  )}
                  <label className="priv-check-row">
                    <input
                      type="checkbox"
                      checked={canFabric}
                      onChange={(e) => setCanFabric(e.target.checked)}
                    />
                    <div>
                      <strong>Fabric Godown</strong>
                      <div className="field-hint">
                        Receive fabric rolls, assign Fabric Serial No., log Accessories &amp; DC photo
                      </div>
                    </div>
                  </label>
                  <label className="priv-check-row">
                    <input
                      type="checkbox"
                      checked={canCutting}
                      onChange={(e) => setCanCutting(e.target.checked)}
                    />
                    <div>
                      <strong>Cutting</strong>
                      <div className="field-hint">
                        Create Catalog Ranges (1001–1008) &amp; enter Color × Size cut pieces
                      </div>
                    </div>
                  </label>
                  <label className="priv-check-row">
                    <input
                      type="checkbox"
                      checked={canVendorOps}
                      onChange={(e) => setCanVendorOps(e.target.checked)}
                    />
                    <div>
                      <strong>Vendor Operations (Stitching · Embroidery · Printing)</strong>
                      <div className="field-hint">
                        Dispatch lots to vendors, direct vendor-to-vendor handoffs &amp; receive/count at unit
                      </div>
                    </div>
                  </label>
                  <label className="priv-check-row">
                    <input
                      type="checkbox"
                      checked={canQcPacking}
                      onChange={(e) => setCanQcPacking(e.target.checked)}
                    />
                    <div>
                      <strong>QC, Packing &amp; Dispatch</strong>
                      <div className="field-hint">
                        Record Adas pieces, Box/Loose split &amp; mark Customer Dispatch
                      </div>
                    </div>
                  </label>
                  <label className="priv-check-row">
                    <input
                      type="checkbox"
                      checked={canManageVendors}
                      onChange={(e) => setCanManageVendors(e.target.checked)}
                    />
                    <div>
                      <strong>Add &amp; Edit Vendors</strong>
                      <div className="field-hint">
                        Add or update Fabric Suppliers, Stitching Sections, Embroidery &amp; Printing vendors (delete remains Manager-only)
                      </div>
                    </div>
                  </label>
                  <label className="priv-check-row">
                    <input
                      type="checkbox"
                      checked={canViewCosts}
                      onChange={(e) => setCanViewCosts(e.target.checked)}
                    />
                    <div>
                      <strong>View Bill Amounts (INR ₹)</strong>
                      <div className="field-hint">
                        Leave unchecked to keep fabric prices hidden from staff
                      </div>
                    </div>
                  </label>
                  <label className="priv-check-row">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                    />
                    <div>
                      <strong>Account Active</strong>
                    </div>
                  </label>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setStaffModal({ open: false })}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Privileges'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Vendor Modal */}
      {vendorModal.open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-sheet" onSubmit={handleVendorSubmit}>
            <div className="modal-header">
              <h2 className="modal-title">
                {vendorModal.editing ? 'Edit Vendor' : 'Add Vendor / Section'}
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setVendorModal({ open: false })}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="v-name">Vendor / Section Name *</label>
                  <input
                    id="v-name"
                    required
                    maxLength={120}
                    value={vName}
                    onChange={(e) => setVName(e.target.value)}
                    placeholder="e.g. Section E — Shiva Stitching"
                  />
                </div>
                <div className="field">
                  <label htmlFor="v-type">Specialty *</label>
                  <select
                    id="v-type"
                    value={vType}
                    onChange={(e) => setVType(e.target.value as VendorType)}
                  >
                    <option value="stitching_section">Stitching Section</option>
                    <option value="embroidery">Embroidery Vendor</option>
                    <option value="printing">Printing Vendor</option>
                    <option value="fabric_supplier">Fabric Supplier</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="v-rate">Missing Piece Debit Rate (₹/pc)</label>
                  <input
                    id="v-rate"
                    type="number"
                    min={0}
                    value={vDebitRate}
                    onChange={(e) => setVDebitRate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="v-contact">Contact Person</label>
                  <input
                    id="v-contact"
                    maxLength={80}
                    value={vContact}
                    onChange={(e) => setVContact(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="v-phone">Phone</label>
                  <input
                    id="v-phone"
                    type="tel"
                    maxLength={30}
                    value={vPhone}
                    onChange={(e) => setVPhone(e.target.value)}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="v-loc">Location</label>
                  <input
                    id="v-loc"
                    maxLength={120}
                    value={vLocation}
                    onChange={(e) => setVLocation(e.target.value)}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="v-notes">Notes</label>
                  <textarea
                    id="v-notes"
                    maxLength={400}
                    value={vNotes}
                    onChange={(e) => setVNotes(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setVendorModal({ open: false })}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Vendor'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
