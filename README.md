# SDS garments — T-Shirt Manufacturing & Vendor Flow Manager

A flexible, mobile-first web application for managing T-shirt manufacturing operations across internal factory departments and outside job-work vendors—supporting both **Yarn-start** and **Fabric-start** production lots, tracked in **kg**, **INR (₹)**, and **pieces**.

## Core Capabilities

- **Daily, Weekly, Monthly & Yearly Trend Dashboards**: Track pieces produced, fabric/yarn weight processed (`kg`), production & job-work spend (`₹`), rejection/wastage rates, and in-house vs. vendor activity.
- **Dual-Start Production Lots**: Start any batch from raw yarn (*Yarn Store → Knitting → Dyeing → Cutting...*) or directly from ready fabric (*Fabric Store / Cutting...*).
- **Internal Floor & Outside Vendor Challans**: Log in-house floor runs, outward dispatches to knitting/dyeing/printing/stitching/washing vendors, inward receipts, shrinkage/rejection reconciliation, and overdue return alerts.
- **Outside Vendor Directory & Balances**: Track vendor rates (`₹/kg` or `₹/pc`), lead times, pending balances currently outside, rejection rates, and 1-tap mobile calling.
- **Yarn & Fabric Inventory**: Manage raw yarn cones, grey/dyed fabric rolls, and neck ribs in `kg` and `₹/kg` with low-stock alerts.
- **Configurable Workflow Stages**: Add, rename, reorder, enable/disable stages, or switch stages between In-House and Outside Vendor directly in the app.

## Local Development

```bash
npm install
npm run dev
```

## Production Build & Start

```bash
npm run build
npm start
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the modular layout and extension guide.
