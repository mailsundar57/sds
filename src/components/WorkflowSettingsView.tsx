import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Database,
  Download,
  Edit3,
  Factory,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { exportRowsToCsv } from '../lib/format';
import type {
  MaterialItem,
  MovementRecord,
  ProductionLot,
  Vendor,
  WorkflowStage,
} from '../types/domain';

interface WorkflowSettingsViewProps {
  stages: WorkflowStage[];
  lots: ProductionLot[];
  vendors: Vendor[];
  materials: MaterialItem[];
  movements: MovementRecord[];
  isSignedIn: boolean;
  isSeeding: boolean;
  onAddStage: () => void;
  onEditStage: (stage: WorkflowStage) => void;
  onDeleteStage: (stage: WorkflowStage) => void;
  onReorderStage: (stage: WorkflowStage, direction: 'up' | 'down') => void;
  onToggleStageActive: (stage: WorkflowStage) => void;
  onLoadDefaultStages: () => void;
  onLoadSampleFactory: () => void;
}

export const WorkflowSettingsView: React.FC<WorkflowSettingsViewProps> = ({
  stages,
  lots,
  vendors,
  materials,
  movements,
  isSignedIn,
  isSeeding,
  onAddStage,
  onEditStage,
  onDeleteStage,
  onReorderStage,
  onToggleStageActive,
  onLoadDefaultStages,
  onLoadSampleFactory,
}) => {
  const sorted = [...stages].sort((a, b) => a.order - b.order);

  const exportLotsCsv = () => {
    exportRowsToCsv(
      `sds-garments-lots-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Lot Code',
        'Style',
        'Buyer',
        'Start Source',
        'Color',
        'Stage',
        'Location',
        'Vendor',
        'Target Pieces',
        'Cut Pieces',
        'Ready Pieces',
        'Bundle Size',
        'Dispatchable Pieces',
        'Adas Pieces',
        'Loose Pieces',
        'Material (kg)',
        'Wastage (kg)',
        'Actual Cost (INR)',
        'Selling Price/Pc (INR)',
        'Status',
        'Start Date',
        'Due Date',
      ],
      lots.map((l) => [
        l.lotCode,
        l.styleName,
        l.buyerName,
        l.startSource,
        l.color,
        l.currentStageName,
        l.currentLocationType,
        l.currentVendorName || 'In-House',
        l.targetPieces,
        l.cutPieces || 0,
        l.completedPieces,
        l.bundleSize || 10,
        l.dispatchablePieces || 0,
        l.rejectedPieces,
        l.loosePieces || 0,
        l.actualMaterialKg || l.plannedMaterialKg,
        l.wastageKg,
        l.actualCostInr,
        l.sellingPricePerPieceInr,
        l.status,
        l.startDate,
        l.dueDate,
      ])
    );
  };

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Flexible Production Pipeline</h2>
            <p className="card-subtitle">
              Add, rename, reorder, or switch stages between In-House and Outside
              Vendor anytime as your T-shirt factory evolves.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {sorted.length === 0 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onLoadDefaultStages}
                disabled={isSeeding}
              >
                <RotateCcw size={15} /> Load Default 11 Stages
              </button>
            )}
            <button
              id="btn-add-stage"
              type="button"
              className="btn btn-primary"
              onClick={onAddStage}
            >
              <Plus size={16} /> Add Stage
            </button>
          </div>
        </div>

        {sorted.length === 0 ? (
          <div className="empty-state">
            <div style={{ fontWeight: 700 }}>No stages configured yet</div>
            <div style={{ fontSize: '13.5px' }}>
              Load the standard T-shirt manufacturing pipeline (Yarn Store →
              Knitting → Dyeing → Fabric Store → Cutting → Printing → Stitching →
              Washing → QC → Packing → Dispatch) or create your own.
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {sorted.map((stage, idx) => (
              <div
                key={stage.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-hairline)',
                  background: stage.isActive ? 'var(--bg-surface)' : 'var(--bg-subtle)',
                  opacity: stage.isActive ? 1 : 0.65,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="mono" style={{ fontSize: '12px', color: 'var(--text-muted)', width: '22px' }}>
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="badge badge-neutral mono">{stage.code}</span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14.5px' }}>
                      {stage.name}
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        color: 'var(--text-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        {stage.defaultLocationType === 'vendor' ? (
                          <Building2 size={12} color="var(--accent-copper)" />
                        ) : (
                          <Factory size={12} color="var(--bg-ink)" />
                        )}
                        {stage.defaultLocationType === 'vendor'
                          ? 'Default: Outside Vendor'
                          : 'Default: In-House'}
                      </span>
                      <span>· Unit: {stage.unit}</span>
                      <span>· Norm loss: {stage.expectedLossPct}%</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onToggleStageActive(stage)}
                  >
                    {stage.isActive ? 'Active' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Move ${stage.name} up`}
                    disabled={idx === 0}
                    onClick={() => onReorderStage(stage, 'up')}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Move ${stage.name} down`}
                    disabled={idx === sorted.length - 1}
                    onClick={() => onReorderStage(stage, 'down')}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Edit ${stage.name}`}
                    onClick={() => onEditStage(stage)}
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Delete ${stage.name}`}
                    onClick={() => onDeleteStage(stage)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Data Tools & Quick Onboarding */}
      <div className="equal-two-col">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Quick Start &amp; Demo Data</h2>
              <p className="card-subtitle">
                Populate sample Yarn &amp; Fabric lots, Tiruppur-style vendors,
                and 12+ months of trend history to explore all dashboards.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              id="btn-load-sample-factory"
              type="button"
              className="btn btn-dark"
              onClick={onLoadSampleFactory}
              disabled={isSeeding}
            >
              <Database size={15} />
              {isSeeding
                ? 'Setting up...'
                : isSignedIn
                ? 'Load Sample Factory Data'
                : 'Sign In & Load Sample Data'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onLoadDefaultStages}
              disabled={isSeeding}
            >
              <RotateCcw size={15} /> Seed Stages Only
            </button>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Export Factory Reports</h2>
              <p className="card-subtitle">
                Download spreadsheet-ready CSV files for accounting or team
                review ({lots.length} lots · {movements.length} moves ·{' '}
                {vendors.length} vendors · {materials.length} stock items).
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={exportLotsCsv}
              disabled={lots.length === 0}
            >
              <Download size={15} /> Export Lots CSV
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
