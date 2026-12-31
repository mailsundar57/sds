# SDS garments Architecture Guide

SDS garments is designed specifically for a **T-shirt manufacturing company** that needs flexibility over rigid ERP lock-in.

## 1. Flexible Core Principles

1. **Data-Driven Workflow Stages (`stages` collection)**
   - Production stages are **not hardcoded** into UI logic.
   - Managers can add, rename, reorder, disable, or toggle stages between **In-House** and **Outside Vendor** directly from the **Workflow & Setup** tab on a phone.
   - Each stage defines its tracking unit (`kg` for yarn/knitting/dyeing/fabric; `pieces` for cutting/printing/stitching/washing/QC/packing/dispatch) and expected process loss %.

2. **Dual Entry Point (Yarn-Start vs. Fabric-Start)**
   - Every `ProductionLot` declares `startSource: "yarn" | "fabric"`.
   - Lots starting from raw yarn enter at `Yarn Store → Knitting → Dyeing & Compacting → Cutting...`.
   - Lots starting from ready fabric enter directly at `Fabric Store` or `Cutting` while still rolling up into the exact same cost (₹), weight (kg), rejection, and trend analytics.

3. **Unified Movement & Job-Work Challan Engine (`movements` collection)**
   - Internal floor operations (`internal_run`), outward dispatches to job-work vendors (`outward_vendor`), and receipts back (`inward_vendor`) all live in one auditable ledger.
   - Logging a movement automatically updates the parent lot's current stage, location, vendor assignment, cumulative INR spend, wastage kg, rejected pieces, and completion progress.

4. **Pure Trend Analytics Layer (`src/services/analyticsService.ts`)**
   - All Daily (14d), Weekly (12w), Monthly (12m), and Yearly trend aggregations, WIP pipeline summaries, and vendor pending balances are pure functions.
   - Adding a new KPI, margin report, or buyer-wise trend requires zero database migration.

## 2. Module Map

| File | Responsibility |
| --- | --- |
| `firebase-blueprint.json` | Canonical schema contract for all 5 Firestore collections |
| `firestore.rules` | Owner-isolated, schema-validated Firestore security rules |
| `src/types/domain.ts` | Strongly typed TypeScript domain interfaces |
| `src/config/defaultWorkflow.ts` | Default 11-stage T-shirt pipeline & sample dataset generator |
| `src/services/firestoreService.ts` | Real-time Firestore listeners & CRUD mutations |
| `src/services/analyticsService.ts` | Daily/Weekly/Monthly/Yearly trend & vendor balance engine |
| `src/components/DashboardView.tsx` | Mobile-first executive dashboard & interactive charts |
| `src/components/LotsView.tsx` | Lot tracker with Yarn/Fabric filters & movement trails |
| `src/components/MovementsView.tsx` | Floor run & vendor challan log with CSV export |
| `src/components/VendorsView.tsx` | Outside vendor directory, pending kg/pcs, & 1-tap calls |
| `src/components/InventoryView.tsx` | Yarn & fabric stock in kg and INR/kg |
| `src/components/WorkflowSettingsView.tsx` | Live stage configurator, sample loader, & CSV export |
| `src/components/Modals.tsx` | Touch-friendly mobile bottom-sheet forms |
| `server.js` | Minimal Node.js Express server serving the production bundle |

## 3. How to Extend as Your Factory Grows

- **Add new fields (e.g., GST %, buyer PO file link, stitching line number):** Add the field to `firebase-blueprint.json`, `firestore.rules`, `src/types/domain.ts`, and the corresponding form in `src/components/Modals.tsx`.
- **Add multi-user roles (storekeeper, floor supervisor, accountant):** Add a `factoryId` / `members` map to documents and relax read/write rules by role in `firestore.rules`.
- **Add barcode / QR lot scanning:** Add a camera scan trigger in `LotsView` / `MovementsView` that filters by `lotCode`.
