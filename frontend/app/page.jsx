'use client';

import { apiRequest } from '../lib/api';
import WorkspaceModuleView from '../components/workspace-module-view';
import Link from 'next/link';
import React, { useState, useMemo, useEffect } from 'react';
import {
  Building2,
  HardHat,
  Briefcase,
  Calculator,
  LayoutDashboard,
  Home,
  Users,
  Key,
  Receipt,
  Wrench,
  UserCheck,
  FileText,
  Landmark,
  BookOpen,
  BarChart3,
  Settings,
  Layers,
  ClipboardList,
  Compass,
  Package,
  Warehouse,
  Truck,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ChevronRight,
  Search,
  Bell,
  Plus,
  ShieldCheck,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  Download,
  Check,
  X,
  Menu,
  LogOut,
  ExternalLink,
  AlertCircle,
  Clock,
  SlidersHorizontal,
  ArrowLeftRight,
  Lock,
  Eye,
  Edit3,
  CheckSquare,
  FolderKanban,
  Sparkles,
  Building,
  MapPin,
  Calendar,
  CreditCard,
  FileSpreadsheet,
  UserPlus,
  RefreshCw,
  ChevronLeft
} from 'lucide-react';

// ============================================================================
// 1. MULTI-TENANT ISOLATED DATA ARCHITECTURE (LEZNARD DESIGN SYSTEM)
// ============================================================================

const INITIAL_TENANTS = {
  'vanguard-estates': {
    id: 'vanguard-estates',
    name: 'Vanguard Estates Ltd',
    legalName: 'Vanguard Estates & Property Management Ltd.',
    type: 'real_estate',
    typeLabel: 'Real Estate & Property Mgmt',
    currency: '$',
    fiscalYear: 'FY 2026',
    plan: 'Enterprise Property',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
    defaultRole: 'Owner • Full Access',
    isOwner: true,
    enabledModules: [
      'dashboard',
      'properties',
      'tenancies',
      'rent_mgmt',
      'maintenance',
      'invoices_bills',
      'banking',
      'accounting',
      'settings'
    ],
    kpis: [
      {
        label: 'Monthly Rent Roll',
        value: '$482,950',
        delta: '+4.8%',
        positive: true,
        subtext: '138 of 142 units billed'
      },
      {
        label: 'Collection Rate',
        value: '94.2%',
        delta: '+1.6%',
        positive: true,
        subtext: '$454,938 collected MTD'
      },
      {
        label: 'Portfolio Occupancy',
        value: '96.8%',
        delta: '+0.7%',
        positive: true,
        subtext: '4 vacant units across 6 buildings'
      },
      {
        label: 'Open Maintenance',
        value: '11 Tickets',
        delta: '3 Urgent',
        positive: false,
        subtext: 'Avg resolution: 18 hrs'
      }
    ],
    chartTitle: 'Rental Revenue vs. Property Operating Expenses (6 Months)',
    chartData: [
      { label: 'Jul', rev: 445000, exp: 162000 },
      { label: 'Aug', rev: 452000, exp: 158000 },
      { label: 'Sep', rev: 460500, exp: 174000 },
      { label: 'Oct', rev: 468000, exp: 165000 },
      { label: 'Nov', rev: 475200, exp: 169000 },
      { label: 'Dec', rev: 482950, exp: 161400 }
    ],
    properties: [
      {
        id: 'PROP-01',
        name: 'The Meridian Residences',
        location: 'Victoria Island, Lagos',
        category: 'Luxury Multifamily',
        totalUnits: 48,
        occupiedUnits: 47,
        monthlyRoll: 192000,
        owner: 'Vanguard Core Fund I',
        status: 'Active'
      },
      {
        id: 'PROP-02',
        name: 'Harborview Commercial Plaza',
        location: 'Ikoyi, Lagos',
        category: 'Grade-A Office & Retail',
        totalUnits: 24,
        occupiedUnits: 23,
        monthlyRoll: 148500,
        owner: 'Harborview Holdings',
        status: 'Active'
      },
      {
        id: 'PROP-03',
        name: 'Oakridge Garden Townhomes',
        location: 'Lekki Phase 1',
        category: 'Residential Gated Estate',
        totalUnits: 36,
        occupiedUnits: 35,
        monthlyRoll: 86400,
        owner: 'Vanguard Core Fund I',
        status: 'Active'
      },
      {
        id: 'PROP-04',
        name: 'Kensington Suites & Lofts',
        location: 'Ikeja GRA',
        category: 'Serviced Apartments',
        totalUnits: 34,
        occupiedUnits: 33,
        monthlyRoll: 56050,
        owner: 'Dr. T. Adeyemi Trust',
        status: 'Active'
      }
    ],
    units: [
      { unit: 'MR-402', property: 'The Meridian Residences', tenant: 'Amina Bello', leaseEnd: '2027-05-31', rent: 4200, status: 'Occupied', balance: 0 },
      { unit: 'MR-508', property: 'The Meridian Residences', tenant: 'Chinedu Okafor', leaseEnd: '2026-12-31', rent: 4500, status: 'Expiring Soon', balance: 4500 },
      { unit: 'HV-104', property: 'Harborview Commercial Plaza', tenant: 'KoraPay Technologies', leaseEnd: '2028-08-15', rent: 12800, status: 'Occupied', balance: 0 },
      { unit: 'HV-201', property: 'Harborview Commercial Plaza', tenant: '— Vacant —', leaseEnd: '—', rent: 9500, status: 'Vacant', balance: 0 },
      { unit: 'OG-12B', property: 'Oakridge Garden Townhomes', tenant: 'Ngozi Eze', leaseEnd: '2027-03-01', rent: 2400, status: 'Overdue', balance: 4800 },
      { unit: 'KS-305', property: 'Kensington Suites & Lofts', tenant: 'Marcus Vance', leaseEnd: '2027-01-15', rent: 1850, status: 'Occupied', balance: 0 }
    ],
    maintenance: [
      { id: 'MNT-892', unit: 'MR-301 • Meridian', issue: 'Central HVAC Chiller Compressor Fault', priority: 'Urgent', vendor: 'CoolTech MEP', cost: 1850, status: 'In Progress' },
      { id: 'MNT-893', unit: 'HV-Lobby • Harborview', issue: 'Elevator B Door Sensor Calibration', priority: 'High', vendor: 'Otis Elevators', cost: 640, status: 'Scheduled' },
      { id: 'MNT-894', unit: 'OG-08A • Oakridge', issue: 'Perimeter Gate Intercom Replacement', priority: 'Normal', vendor: 'SecureNet Systems', cost: 420, status: 'Completed' }
    ],
    invoices: [
      { id: 'INV-VE-2041', type: 'Invoice', party: 'KoraPay Technologies (Unit HV-104)', date: '2026-12-01', dueDate: '2026-12-10', amount: 12800, status: 'Paid' },
      { id: 'INV-VE-2042', type: 'Invoice', party: 'Chinedu Okafor (Unit MR-508)', date: '2026-12-01', dueDate: '2026-12-05', amount: 4500, status: 'Overdue' },
      { id: 'INV-VE-2043', type: 'Invoice', party: 'Ngozi Eze (Unit OG-12B)', date: '2026-11-01', dueDate: '2026-11-07', amount: 4800, status: 'Overdue' },
      { id: 'BILL-VE-091', type: 'Bill', party: 'CoolTech MEP Services', date: '2026-11-28', dueDate: '2026-12-15', amount: 1850, status: 'Unpaid' },
      { id: 'INV-VE-2044', type: 'Invoice', party: 'Amina Bello (Unit MR-402)', date: '2026-12-01', dueDate: '2026-12-07', amount: 4200, status: 'Paid' },
      { id: 'BILL-VE-092', type: 'Bill', party: 'City Municipal Water & Utility', date: '2026-11-25', dueDate: '2026-12-10', amount: 3420, status: 'Draft' }
    ],
    bankAccounts: [
      { id: 'BA-VE-1', name: 'Operating Account • Zenith Corporate', number: '•••• 4821', balance: 618420.50, unmatched: 2 },
      { id: 'BA-VE-2', name: 'Tenant Security Deposit Escrow', number: '•••• 9014', balance: 342800.00, unmatched: 0 },
      { id: 'BA-VE-3', name: 'Owner Disbursement Clearing', number: '•••• 1139', balance: 128950.00, unmatched: 1 }
    ],
    bankFeed: [
      { id: 'BF-101', date: '2026-12-02', desc: 'ACH CREDIT KORAPAY TECH RENT DEC', amount: 12800, ledgerMatch: 'INV-VE-2041 • KoraPay Technologies', matched: true },
      { id: 'BF-102', date: '2026-12-01', desc: 'WIRE IN AMINA BELLO MR402', amount: 4200, ledgerMatch: 'INV-VE-2044 • Amina Bello', matched: false },
      { id: 'BF-103', date: '2026-11-30', desc: 'DEBIT CARD OTIS ELEVATOR MAINT', amount: -640, ledgerMatch: 'MNT-893 • Otis Elevators', matched: false }
    ],
    financials: {
      pnl: [
        { category: 'Revenue', items: [
          { code: '4100', name: 'Residential Rental Income', amount: 334450 },
          { code: '4200', name: 'Commercial Lease Revenue', amount: 148500 },
          { code: '4300', name: 'Service Charge & Parking Fees', amount: 38200 }
        ]},
        { category: 'Operating Expenses', items: [
          { code: '5100', name: 'Repairs & Preventive Maintenance', amount: 64200 },
          { code: '5200', name: 'Property Insurance & Municipal Rates', amount: 42800 },
          { code: '5300', name: 'Facility Security & Cleaning', amount: 34400 },
          { code: '5400', name: 'Property Management Payroll', amount: 20000 }
        ]}
      ],
      balanceSheet: {
        assets: [
          { name: 'Cash & Escrow Balances', amount: 1090170.50 },
          { name: 'Tenant Rent Receivables', amount: 28012.00 },
          { name: 'Investment Properties (Net)', amount: 18450000.00 }
        ],
        liabilities: [
          { name: 'Tenant Security Deposits Held', amount: 342800.00 },
          { name: 'Accounts Payable & Owner Distributions', amount: 146500.00 },
          { name: 'Long-Term Mortgage Facility', amount: 6200000.00 }
        ],
        equity: 12878882.50
      }
    },
    accountantAccess: {
      firmName: 'Sterling & Vance LLP',
      leadPartner: 'Claire Vance, CPA',
      status: 'Active',
      grantedPermissions: ['View Financial Reports', 'Reconcile Bank Feeds', 'Review & Post Journals']
    }
  },

  'apex-civil': {
    id: 'apex-civil',
    name: 'Apex Civil & Structural Corp',
    legalName: 'Apex Civil Engineering & Infrastructure Ltd.',
    type: 'construction',
    typeLabel: 'Construction & Civil Engineering',
    currency: '$',
    fiscalYear: 'FY 2026',
    plan: 'Enterprise Engineering',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
    defaultRole: 'Owner • Managing Director',
    isOwner: true,
    enabledModules: [
      'dashboard',
      'projects',
      'boq_wbs',
      'materials_stores',
      'subcontractors',
      'invoices_bills',
      'banking',
      'accounting',
      'settings'
    ],
    kpis: [
      {
        label: 'Active Contract Value',
        value: '$24.85M',
        delta: '4 Active Sites',
        positive: true,
        subtext: '$14.2M certified to date'
      },
      {
        label: 'Certified Valuations (IPC)',
        value: '$1,840,000',
        delta: '+12.4%',
        positive: true,
        subtext: 'IPC #07 approved by Consultant'
      },
      {
        label: 'Cost Variance (BOQ)',
        value: '-2.1% Under',
        delta: '+$84,200 Saved',
        positive: true,
        subtext: 'Actual vs. Baseline BOQ'
      },
      {
        label: 'Unbilled Work-in-Progress',
        value: '$615,400',
        delta: 'Due in 6 days',
        positive: false,
        subtext: 'Awaiting Resident Engineer sign-off'
      }
    ],
    chartTitle: 'Contract Budget (BOQ) vs. Actual Site Costs by Project ($K)',
    chartData: [
      { label: 'Lot 1 Hwy', rev: 920000, exp: 865000 },
      { label: 'Civic Tower', rev: 1250000, exp: 1190000 },
      { label: 'East Bridge', rev: 680000, exp: 705000 },
      { label: 'Port Drain', rev: 540000, exp: 492000 },
      { label: 'North Sub', rev: 410000, exp: 388000 },
      { label: 'Metro Rd', rev: 790000, exp: 742000 }
    ],
    projects: [
      {
        id: 'PRJ-2601',
        name: 'Coastal Expressway Lot 2 (Km 14+200 – Km 28+800)',
        client: 'Ministry of Works & Infrastructure',
        contractSum: 11400000,
        actualCost: 6820000,
        progress: 64,
        alignmentStatus: 'Earthworks & Sub-base 82% • Asphalt Binder Km 21+400',
        status: 'On Schedule'
      },
      {
        id: 'PRJ-2602',
        name: 'Nova Financial Center (18-Story RC Frame)',
        client: 'Nova Capital Developments',
        contractSum: 8250000,
        actualCost: 4610000,
        progress: 58,
        alignmentStatus: 'Level 14 Post-Tensioned Slab Pour Completed',
        status: 'On Schedule'
      },
      {
        id: 'PRJ-2603',
        name: 'Eastern Creek Box Culvert & Stormwater Outfall',
        client: 'Urban Flood Control Authority',
        contractSum: 3100000,
        actualCost: 2290000,
        progress: 71,
        alignmentStatus: 'Sheet Piling Complete • Rebar Cage Section C4',
        status: 'Cost Watch'
      },
      {
        id: 'PRJ-2604',
        name: 'Gateway Industrial Park Access Road',
        client: 'Gateway Logistics Freezone',
        contractSum: 2100000,
        actualCost: 695000,
        progress: 35,
        alignmentStatus: 'Topsoil Stripping & Geotechnical CBR Testing',
        status: 'On Schedule'
      }
    ],
    wbsItems: [
      { code: 'WBS-1.0', package: 'Site Clearing, Topsoil Strip & Setting Out', project: 'Coastal Expressway Lot 2', boqBudget: 1200000, actualCost: 1145000, completion: 100 },
      { code: 'WBS-2.1', package: 'Cut-to-Fill Earthworks & Laterite Sub-base', project: 'Coastal Expressway Lot 2', boqBudget: 3450000, actualCost: 3120000, completion: 88 },
      { code: 'WBS-3.4', package: 'Reinforced Concrete Box Culverts (Ch 18+500)', project: 'Coastal Expressway Lot 2', boqBudget: 2150000, actualCost: 1690000, completion: 76 },
      { code: 'WBS-4.2', package: 'Asphaltic Concrete Binder & Wearing Course', project: 'Coastal Expressway Lot 2', boqBudget: 4600000, actualCost: 865000, completion: 22 }
    ],
    materials: [
      { sku: 'MAT-CEM-50', name: 'OPC 42.5N Bulk Cement (Tons)', store: 'Central Batching Plant', stock: 340, reorder: 150, unitCost: 145, status: 'Healthy' },
      { sku: 'MAT-RBR-16', name: 'High-Yield Deformed Rebar Y16/Y25 (Tons)', store: 'Site Yard B', stock: 42, reorder: 50, unitCost: 890, status: 'Low Stock' },
      { sku: 'MAT-BIT-60', name: 'Bitumen 60/70 Penetration Grade (Drums)', store: 'Asphalt Depot', stock: 620, reorder: 200, unitCost: 210, status: 'Healthy' },
      { sku: 'MAT-DSL-01', name: 'Automotive Gas Oil / Plant Diesel (Liters)', store: 'Mobile Fuel Tanker 02', stock: 8400, reorder: 10000, unitCost: 1.15, status: 'Low Stock' }
    ],
    subcontractors: [
      { id: 'SUB-01', name: 'GeoDrill Foundation & Piling Ltd', scope: 'Bored Piles & Sheet Piling', certified: 680000, retention: 68000, payable: 142000 },
      { id: 'SUB-02', name: 'Titan Earthmovers & Haulage', scope: 'Laterite Haulage & Compaction', certified: 920000, retention: 92000, payable: 88500 },
      { id: 'SUB-03', name: 'VoltGrid MEP Contractors', scope: 'High-Rise Electrical Risers', certified: 410000, retention: 41000, payable: 64000 }
    ],
    invoices: [
      { id: 'IPC-AC-007', type: 'Invoice', party: 'Ministry of Works (Coastal Lot 2 IPC #07)', date: '2026-11-28', dueDate: '2026-12-18', amount: 1120000, status: 'Paid' },
      { id: 'IPC-AC-008', type: 'Invoice', party: 'Nova Capital Developments (IPC #05)', date: '2026-12-01', dueDate: '2026-12-15', amount: 720000, status: 'Unpaid' },
      { id: 'BILL-AC-412', type: 'Bill', party: 'Dangote Cement Bulk Supply', date: '2026-11-26', dueDate: '2026-12-06', amount: 94250, status: 'Unpaid' },
      { id: 'BILL-AC-413', type: 'Bill', party: 'GeoDrill Foundation & Piling Ltd', date: '2026-11-20', dueDate: '2026-11-30', amount: 142000, status: 'Overdue' },
      { id: 'BILL-AC-414', type: 'Bill', party: 'Caterpillar Plant Hire & Spares', date: '2026-12-01', dueDate: '2026-12-20', amount: 38400, status: 'Draft' }
    ],
    bankAccounts: [
      { id: 'BA-AC-1', name: 'Main Project Operating Account', number: '•••• 7730', balance: 2485900.00, unmatched: 3 },
      { id: 'BA-AC-2', name: 'Advance Payment Guarantee Escrow', number: '•••• 3319', balance: 1150000.00, unmatched: 0 },
      { id: 'BA-AC-3', name: 'Subcontractor Retention Reserve', number: '•••• 6042', balance: 412500.00, unmatched: 1 }
    ],
    bankFeed: [
      { id: 'BF-201', date: '2026-12-02', desc: 'TREASURY EFT MIN OF WORKS IPC 07', amount: 1120000, ledgerMatch: 'IPC-AC-007 • Ministry of Works', matched: true },
      { id: 'BF-202', date: '2026-11-30', desc: 'WIRE OUT DANGOTE CEMENT BULK', amount: -94250, ledgerMatch: 'BILL-AC-412 • Dangote Cement', matched: false },
      { id: 'BF-203', date: '2026-11-29', desc: 'POS DIESEL BULK DEPOT #4', amount: -18400, ledgerMatch: 'WBS-2.1 • Plant Fuel Cost', matched: false }
    ],
    financials: {
      pnl: [
        { category: 'Contract Revenue', items: [
          { code: '4010', name: 'Certified Civil & Roadway Valuations', amount: 1120000 },
          { code: '4020', name: 'Building & Structural Valuations', amount: 720000 }
        ]},
        { category: 'Direct Project Costs', items: [
          { code: '5010', name: 'Construction Materials Issued (Cement, Rebar, Bitumen)', amount: 642000 },
          { code: '5020', name: 'Subcontractor Certified Works', amount: 384000 },
          { code: '5030', name: 'Heavy Plant, Equipment Hire & Diesel', amount: 218000 },
          { code: '5040', name: 'Site Engineering & Direct Labor', amount: 146000 }
        ]}
      ],
      balanceSheet: {
        assets: [
          { name: 'Cash & Advance Guarantee Accounts', amount: 4048400.00 },
          { name: 'Certified IPC Receivables & Retention', amount: 1645000.00 },
          { name: 'Site Materials Inventory & WIP', amount: 1295400.00 },
          { name: 'Heavy Earthmoving Fleet & Plant (Net)', amount: 6840000.00 }
        ],
        liabilities: [
          { name: 'Subcontractor Payables & Retentions', amount: 695500.00 },
          { name: 'Unamortized Mobilization Advances', amount: 1850000.00 },
          { name: 'Equipment Finance Leases', amount: 2140000.00 }
        ],
        equity: 9143300.00
      }
    },
    accountantAccess: {
      firmName: 'Sterling & Vance LLP',
      leadPartner: 'David Sterling, FCA',
      status: 'Active',
      grantedPermissions: ['View Financial Reports', 'Reconcile Bank Feeds', 'Audit Project WIP & Journals']
    }
  },

  'meridian-trade': {
    id: 'meridian-trade',
    name: 'Meridian Trade & Supply Co.',
    legalName: 'Meridian Commercial Distribution & Supply Ltd.',
    type: 'general',
    typeLabel: 'General Business & Trading',
    currency: '$',
    fiscalYear: 'FY 2026',
    plan: 'Business Pro',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    defaultRole: 'Owner • Full Access',
    isOwner: true,
    enabledModules: [
      'dashboard',
      'inventory_trade',
      'invoices_bills',
      'banking',
      'accounting',
      'settings'
    ],
    kpis: [
      {
        label: 'Monthly Net Sales',
        value: '$318,400',
        delta: '+9.3%',
        positive: true,
        subtext: '148 wholesale orders fulfilled'
      },
      {
        label: 'Gross Profit Margin',
        value: '34.6%',
        delta: '+1.8%',
        positive: true,
        subtext: '$110,166 gross profit MTD'
      },
      {
        label: 'Accounts Receivable',
        value: '$64,280',
        delta: '$11.4k Overdue',
        positive: false,
        subtext: 'Avg DSO: 21 days'
      },
      {
        label: 'Inventory Valuation',
        value: '$412,900',
        delta: '4 Low SKUs',
        positive: true,
        subtext: '1,840 active SKUs in 2 warehouses'
      }
    ],
    chartTitle: 'Wholesale Revenue vs. Cost of Goods Purchased (6 Months)',
    chartData: [
      { label: 'Jul', rev: 264000, exp: 176000 },
      { label: 'Aug', rev: 279000, exp: 184000 },
      { label: 'Sep', rev: 291000, exp: 192000 },
      { label: 'Oct', rev: 288000, exp: 189000 },
      { label: 'Nov', rev: 304000, exp: 199000 },
      { label: 'Dec', rev: 318400, exp: 208200 }
    ],
    products: [
      { sku: 'PRD-8801', name: 'Industrial Solar Inverter 10kVA Hybrid', category: 'Clean Energy', stock: 44, unitPrice: 1850, costPrice: 1240, status: 'In Stock' },
      { sku: 'PRD-8804', name: 'LiFePO4 Rack Battery Module 5.12kWh', category: 'Clean Energy', stock: 9, unitPrice: 1420, costPrice: 960, status: 'Low Stock' },
      { sku: 'PRD-8812', name: 'Commercial POS Terminal Dual-Screen', category: 'Retail Tech', stock: 86, unitPrice: 540, costPrice: 330, status: 'In Stock' },
      { sku: 'PRD-8819', name: 'Thermal Barcode Label Printer 4x6', category: 'Retail Tech', stock: 12, unitPrice: 210, costPrice: 125, status: 'Low Stock' }
    ],
    invoices: [
      { id: 'INV-MT-9012', type: 'Invoice', party: 'SunGrid Retail Partners', date: '2026-12-01', dueDate: '2026-12-15', amount: 34200, status: 'Paid' },
      { id: 'INV-MT-9013', type: 'Invoice', party: 'MetroMart Superstores', date: '2026-11-18', dueDate: '2026-12-02', amount: 11400, status: 'Overdue' },
      { id: 'BILL-MT-501', type: 'Bill', party: 'Shenzhen PowerTech Export', date: '2026-11-24', dueDate: '2026-12-14', amount: 52800, status: 'Unpaid' },
      { id: 'INV-MT-9014', type: 'Invoice', party: 'Apex Commercial Solutions', date: '2026-12-02', dueDate: '2026-12-17', amount: 18680, status: 'Unpaid' }
    ],
    bankAccounts: [
      { id: 'BA-MT-1', name: 'Commercial Checking • Main', number: '•••• 2204', balance: 284120.00, unmatched: 1 },
      { id: 'BA-MT-2', name: 'FX Trade & Supplier Settlement', number: '•••• 8810', balance: 142600.00, unmatched: 1 }
    ],
    bankFeed: [
      { id: 'BF-301', date: '2026-12-02', desc: 'ACH DEPOSIT SUNGRID RETAIL', amount: 34200, ledgerMatch: 'INV-MT-9012 • SunGrid Retail', matched: true },
      { id: 'BF-302', date: '2026-11-30', desc: 'CUSTOMS DUTY & PORT CLEARING', amount: -6420, ledgerMatch: '5120 • Freight & Customs Duty', matched: false }
    ],
    financials: {
      pnl: [
        { category: 'Trading Revenue', items: [
          { code: '4000', name: 'Wholesale Product Sales', amount: 318400 }
        ]},
        { category: 'Cost of Sales & Operating Expenses', items: [
          { code: '5000', name: 'Cost of Goods Sold (COGS)', amount: 208234 },
          { code: '6100', name: 'Warehouse Logistics & Freight', amount: 24500 },
          { code: '6200', name: 'Sales & Admin Salaries', amount: 31200 }
        ]}
      ],
      balanceSheet: {
        assets: [
          { name: 'Cash & FX Trade Balances', amount: 426720.00 },
          { name: 'Trade Accounts Receivable', amount: 64280.00 },
          { name: 'Finished Goods Inventory', amount: 412900.00 }
        ],
        liabilities: [
          { name: 'Trade Accounts Payable', amount: 98400.00 },
          { name: 'VAT & Corporate Tax Payable', amount: 28100.00 }
        ],
        equity: 777400.00
      }
    },
    accountantAccess: {
      firmName: 'Sterling & Vance LLP',
      leadPartner: 'Sarah Jenkins, ACCA',
      status: 'Active',
      grantedPermissions: ['View Financial Reports']
    }
  },

  'horizon-logistics': {
    id: 'horizon-logistics',
    name: 'Horizon Cold-Chain Logistics',
    legalName: 'Horizon Cold-Chain & Freight Logistics Ltd.',
    type: 'general',
    typeLabel: 'Logistics & Warehousing',
    currency: '$',
    fiscalYear: 'FY 2026',
    plan: 'Business Pro',
    badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
    defaultRole: 'Owner • Chief Executive',
    isOwner: true,
    enabledModules: [
      'dashboard',
      'inventory_trade',
      'invoices_bills',
      'banking',
      'accounting',
      'settings'
    ],
    kpis: [
      { label: 'Monthly Freight Revenue', value: '$246,800', delta: '+6.2%', positive: true, subtext: '92 cold-chain shipments' },
      { label: 'Fleet Utilization', value: '89.4%', delta: '+2.1%', positive: true, subtext: '26 of 29 reefer trucks active' },
      { label: 'Accounts Receivable', value: '$48,900', delta: '$6.2k Overdue', positive: false, subtext: 'Avg DSO: 19 days' },
      { label: 'Cold Storage Capacity', value: '82.0%', delta: 'Healthy', positive: true, subtext: '4 temperature-controlled hubs' }
    ],
    chartTitle: 'Cold-Chain Freight Revenue vs. Fleet Operating Costs (6 Months)',
    chartData: [
      { label: 'Jul', rev: 210000, exp: 148000 },
      { label: 'Aug', rev: 218000, exp: 152000 },
      { label: 'Sep', rev: 225000, exp: 156000 },
      { label: 'Oct', rev: 231000, exp: 160000 },
      { label: 'Nov', rev: 239000, exp: 164000 },
      { label: 'Dec', rev: 246800, exp: 167500 }
    ],
    products: [
      { sku: 'LOG-001', name: 'Pallet Cold Storage (Zone A -20°C)', category: 'Cold Storage', stock: 420, unitPrice: 85, costPrice: 32, status: 'In Stock' },
      { sku: 'LOG-002', name: 'Interstate Reefer Haulage (Per Trip)', category: 'Freight', stock: 29, unitPrice: 2400, costPrice: 1480, status: 'In Stock' }
    ],
    invoices: [
      { id: 'INV-HL-101', type: 'Invoice', party: 'FreshFoods Supermarkets', date: '2026-12-01', dueDate: '2026-12-15', amount: 28400, status: 'Unpaid' },
      { id: 'BILL-HL-044', type: 'Bill', party: 'ThermoKing Reefer Maintenance', date: '2026-11-28', dueDate: '2026-12-12', amount: 6850, status: 'Unpaid' }
    ],
    bankAccounts: [
      { id: 'BA-HL-1', name: 'Horizon Fleet Operating Account', number: '•••• 5510', balance: 194500.00, unmatched: 2 }
    ],
    bankFeed: [
      { id: 'BF-401', date: '2026-12-01', desc: 'ACH DEPOSIT FRESHFOODS LOGISTICS', amount: 18500, ledgerMatch: 'INV-HL-098 • FreshFoods', matched: false }
    ],
    financials: {
      pnl: [
        { category: 'Logistics Revenue', items: [{ code: '4010', name: 'Cold-Chain Freight & Storage Fees', amount: 246800 }] },
        { category: 'Operating Expenses', items: [{ code: '5010', name: 'Reefer Fuel, Fleet Maintenance & Hub Power', amount: 167500 }] }
      ],
      balanceSheet: {
        assets: [{ name: 'Cash & Receivables', amount: 243400.00 }, { name: 'Reefer Fleet & Cold Hubs', amount: 1480000.00 }],
        liabilities: [{ name: 'Fleet Lease & Payables', amount: 490000.00 }],
        equity: 1233400.00
      }
    },
    accountantAccess: {
      firmName: 'Sterling & Vance LLP',
      leadPartner: 'Claire Vance, CPA',
      status: 'Active',
      grantedPermissions: ['View Financial Reports', 'Reconcile Bank Feeds']
    }
  }
};

// Dedicated Accounting Firm Practice Workspace (Completely isolated from client ledgers)
const ACCOUNTING_FIRM_PRACTICE = {
  id: 'sterling-vance-practice',
  name: 'Sterling & Vance LLP',
  legalName: 'Sterling & Vance Chartered Accountants & Advisors LLP',
  registrationNo: 'ICAN / FRC-90482-LLP',
  type: 'accounting_firm',
  typeLabel: 'Accounting Firm Practice',
  role: 'Managing Partner • Practice Admin',
  kpis: [
    { label: 'Authorized Client Entities', value: '3 Active', delta: '+1 Pending Invite', positive: true, subtext: '100% isolated tenant ledgers' },
    { label: 'Draft Entries Awaiting Review', value: '14 Items', delta: 'Across 3 clients', positive: false, subtext: 'Needs partner sign-off' },
    { label: 'Unreconciled Bank Lines', value: '9 Lines', delta: '-6 from yesterday', positive: true, subtext: 'Auto-match confidence > 92%' },
    { label: 'Month-End Close Readiness', value: '86%', delta: 'Dec 2026 Cycle', positive: true, subtext: '2 clients on track for Day 5 close' }
  ],
  clients: [
    {
      tenantId: 'vanguard-estates',
      name: 'Vanguard Estates Ltd',
      businessType: 'Real Estate & Property Mgmt',
      badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
      closeStatus: 'In Review (88%)',
      draftEntries: 5,
      unreconciledLines: 3,
      overdueInvoices: 2,
      assignedStaff: 'Claire Vance, CPA',
      permissions: ['View Financial Reports', 'Reconcile Bank Feeds', 'Review & Post Journals'],
      permissionLevel: 'Bookkeeper & Reporting',
      lastActivity: '18 mins ago'
    },
    {
      tenantId: 'apex-civil',
      name: 'Apex Civil & Structural Corp',
      businessType: 'Construction & Civil Engineering',
      badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
      closeStatus: 'WIP Audit Open (79%)',
      draftEntries: 6,
      unreconciledLines: 4,
      overdueInvoices: 1,
      assignedStaff: 'David Sterling, FCA',
      permissions: ['View Financial Reports', 'Reconcile Bank Feeds', 'Audit Project WIP & Journals'],
      permissionLevel: 'Full Ledger & WIP Audit',
      lastActivity: '1 hour ago'
    },
    {
      tenantId: 'meridian-trade',
      name: 'Meridian Trade & Supply Co.',
      businessType: 'General Business & Trading',
      badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      closeStatus: 'Ready to Close (94%)',
      draftEntries: 3,
      unreconciledLines: 2,
      overdueInvoices: 1,
      assignedStaff: 'Sarah Jenkins, ACCA',
      permissions: ['View Financial Reports'],
      permissionLevel: 'Read-Only Audit & Reports',
      lastActivity: '3 hours ago'
    }
  ],
  reviewQueue: [
    {
      id: 'REV-401',
      tenantId: 'apex-civil',
      clientName: 'Apex Civil & Structural Corp',
      category: 'WIP & Journal Review',
      summary: '6 draft site cost accrual & subcontractor retention journals awaiting partner sign-off',
      targetNav: 'accounting',
      dueDate: 'Today, 5:00 PM',
      priority: 'Urgent',
      assignee: 'David Sterling, FCA'
    },
    {
      id: 'REV-402',
      tenantId: 'vanguard-estates',
      clientName: 'Vanguard Estates Ltd',
      category: 'Bank Feed Reconciliation',
      summary: '3 unmatched escrow & tenant rent wire deposits ($4,200 & -$640)',
      targetNav: 'banking',
      dueDate: 'Tomorrow',
      priority: 'High',
      assignee: 'Claire Vance, CPA'
    },
    {
      id: 'REV-403',
      tenantId: 'vanguard-estates',
      clientName: 'Vanguard Estates Ltd',
      category: 'Overdue Receivables Follow-Up',
      summary: '2 overdue commercial & residential rent invoices totaling $9,300',
      targetNav: 'invoices_bills',
      dueDate: 'Dec 5, 2026',
      priority: 'Normal',
      assignee: 'Claire Vance, CPA'
    },
    {
      id: 'REV-404',
      tenantId: 'meridian-trade',
      clientName: 'Meridian Trade & Supply Co.',
      category: 'Pre-Close Financial Audit',
      summary: 'Review December Profit & Loss and inventory COGS cut-off (Read-Only Scope)',
      targetNav: 'accounting',
      dueDate: 'Dec 6, 2026',
      priority: 'Normal',
      assignee: 'Sarah Jenkins, ACCA'
    }
  ],
  pendingInvites: [
    {
      id: 'INV-PRAC-09',
      tenantId: 'horizon-logistics',
      companyName: 'Horizon Cold-Chain Logistics',
      businessType: 'Logistics & Warehousing',
      badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
      invitedBy: 'Tunde Bakare (CEO)',
      requestedScope: 'Monthly Bookkeeping, Bank Reconciliation & Financial Statements',
      permissions: ['View Financial Reports', 'Reconcile Bank Feeds'],
      permissionLevel: 'Bookkeeper & Reporting',
      sentAt: '2 hours ago'
    }
  ],
  staff: [
    { name: 'David Sterling, FCA', role: 'Managing Partner', clientsCount: 1, openTasks: 4, utilization: '84%' },
    { name: 'Claire Vance, CPA', role: 'Audit & Real Estate Partner', clientsCount: 1, openTasks: 6, utilization: '91%' },
    { name: 'Sarah Jenkins, ACCA', role: 'Senior Tax & Reconciliation Lead', clientsCount: 1, openTasks: 3, utilization: '76%' }
  ]
};

// ============================================================================
// 2. DYNAMIC SIDEBAR NAVIGATION CONFIGURATIONS PER TENANT TYPE
// ============================================================================

const MODULE_DEFINITIONS = {
  // Common Core
  dashboard: { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'Overview' },

  // Real Estate Specific
  properties: { id: 'properties', label: 'Properties & Units', icon: Building2, section: 'Property Operations' },
  tenancies: { id: 'tenancies', label: 'Tenants & Tenancies', icon: Key, section: 'Property Operations' },
  rent_mgmt: { id: 'rent_mgmt', label: 'Rent Management', icon: Receipt, section: 'Property Operations' },
  maintenance: { id: 'maintenance', label: 'Maintenance', icon: Wrench, section: 'Property Operations' },

  // Construction & Civil Specific
  projects: { id: 'projects', label: 'Projects & Alignments', icon: HardHat, section: 'Engineering & Sites' },
  boq_wbs: { id: 'boq_wbs', label: 'WBS, BOQ & Valuations', icon: Layers, section: 'Engineering & Sites' },
  materials_stores: { id: 'materials_stores', label: 'Materials & Stores', icon: Warehouse, section: 'Engineering & Sites' },
  subcontractors: { id: 'subcontractors', label: 'Subcontractors', icon: Truck, section: 'Engineering & Sites' },

  // General Trading Specific
  inventory_trade: { id: 'inventory_trade', label: 'Inventory & Catalog', icon: Package, section: 'Commerce & Stock' },

  // Financial & Accounting Suite
  invoices_bills: { id: 'invoices_bills', label: 'Sales & Purchases', icon: FileText, section: 'Financials' },
  banking: { id: 'banking', label: 'Banking & Reconciliation', icon: Landmark, section: 'Financials' },
  accounting: { id: 'accounting', label: 'Accounting & Reports', icon: BarChart3, section: 'Financials' },

  // Administration
  settings: { id: 'settings', label: 'Settings & Permissions', icon: Settings, section: 'Administration' }
};

const PRACTICE_NAV = [
  { id: 'practice_overview', label: 'Practice Overview', icon: LayoutDashboard, section: 'Practice Command' },
  { id: 'practice_clients', label: 'Client Directory', icon: Building, section: 'Practice Command' },
  { id: 'practice_queue', label: 'Review & Reconciliation Queue', icon: CheckSquare, section: 'Practice Command' },
  { id: 'practice_invitations', label: 'Invitations & Access', icon: UserPlus, section: 'Practice Governance' },
  { id: 'practice_staff', label: 'Practice Team & Assignments', icon: Users, section: 'Practice Governance' },
  { id: 'practice_settings', label: 'Practice Settings', icon: Settings, section: 'Practice Governance' }
];

// ============================================================================
// 3. HELPER FORMATTERS & REUSABLE UI COMPONENTS
// ============================================================================

const formatCurrency = (num) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2
  }).format(num);
};

const StatusBadge = ({ status }) => {
  const styles = {
    Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Occupied: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Healthy: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'In Stock': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'On Schedule': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
    Urgent: 'bg-rose-50 text-rose-700 border-rose-200',
    'Low Stock': 'bg-amber-50 text-amber-700 border-amber-200',
    'Cost Watch': 'bg-amber-50 text-amber-700 border-amber-200',
    'Expiring Soon': 'bg-amber-50 text-amber-700 border-amber-200',
    Unpaid: 'bg-amber-50 text-amber-700 border-amber-200',
    'In Progress': 'bg-purple-50 text-purple-700 border-purple-200',
    Scheduled: 'bg-purple-50 text-purple-700 border-purple-200',
    Draft: 'bg-slate-100 text-slate-600 border-slate-200',
    Vacant: 'bg-slate-100 text-slate-600 border-slate-200'
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5 opacity-80" />
      {status}
    </span>
  );
};

// Crisp Dual-Series SVG Bar Chart
const FinancialBarChart = ({ title, data, revLabel = 'Revenue', expLabel = 'Expenses' }) => {
  const maxVal = Math.max(...data.flatMap((d) => [d.rev, d.exp])) * 1.12;

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">Accrual basis • Isolated tenant ledger</p>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          <span className="flex items-center gap-1.5 text-slate-700">
            <span className="w-2.5 h-2.5 rounded-xs bg-purple-600 inline-block" />
            {revLabel}
          </span>
          <span className="flex items-center gap-1.5 text-slate-700">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
            {expLabel}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-6 gap-3 sm:gap-6 items-end h-48 pt-4 border-b border-slate-100 px-2">
        {data.map((item, idx) => {
          const revPct = Math.round((item.rev / maxVal) * 100);
          const expPct = Math.round((item.exp / maxVal) * 100);
          return (
            <div key={idx} className="flex flex-col items-center h-full justify-end group">
              <div className="flex items-end justify-center gap-1.5 w-full h-36">
                <div
                  style={{ height: `${revPct}%` }}
                  title={`${revLabel}: ${formatCurrency(item.rev)}`}
                  className="w-3.5 sm:w-5 bg-purple-600 hover:bg-purple-700 rounded-t-sm transition-all duration-300 relative"
                />
                <div
                  style={{ height: `${expPct}%` }}
                  title={`${expLabel}: ${formatCurrency(item.exp)}`}
                  className="w-3.5 sm:w-5 bg-emerald-500 hover:bg-emerald-600 rounded-t-sm transition-all duration-300 relative"
                />
              </div>
              <span className="text-xs font-medium text-slate-500 mt-2.5">{item.label}</span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-xs text-slate-500 mt-3 pt-1">
        <span>Peak Period: {formatCurrency(Math.max(...data.map((d) => d.rev)))}</span>
        <span className="text-emerald-700 font-medium">Net Positive Operating Cashflow</span>
      </div>
    </div>
  );
};

// ============================================================================
// 4. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  // Tenant & Workspace State
  const [tenants, setTenants] = useState(INITIAL_TENANTS);
  const [practiceData, setPracticeData] = useState(ACCOUNTING_FIRM_PRACTICE);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedOrganization, setSelectedOrganization] = useState(null);
  const [workspaceSummary, setWorkspaceSummary] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeNav, setActiveNav] = useState('dashboard');

  // Accountant Guest Session State (when entering a client workspace from Sterling & Vance LLP)
  const [accountantSession, setAccountantSession] = useState(null);
  // e.g. { firmName: 'Sterling & Vance LLP', accountantName: 'Claire Vance, CPA', permissions: [...], permissionLevel: '...' }

  // Auth / Portal Screen Preview Mode ('app' | 'portal' | 'login')
  const [authScreenMode, setAuthScreenMode] = useState('login');

  // UI Controls
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [dateRange, setDateRange] = useState('Dec 1 – Dec 31, 2026');
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Table Filters & Pagination
  const [ledgerFilter, setLedgerFilter] = useState('All');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [reportTab, setReportTab] = useState('pnl');
  const [selectedPropertyFilter, setSelectedPropertyFilter] = useState('All');
  const [clientDirectorySearch, setClientDirectorySearch] = useState('');
  const [clientTypeFilter, setClientTypeFilter] = useState('All');

  // New Invoice / Bill Form State
  const [newDocType, setNewDocType] = useState('Invoice');
  const [newDocParty, setNewDocParty] = useState('');
  const [newDocAmount, setNewDocAmount] = useState('');
  const [newDocDueDate, setNewDocDueDate] = useState('2026-12-20');

  const isPracticeWorkspace = activeWorkspaceId === 'sterling-vance-practice';
  const currentTenant = !isPracticeWorkspace ? tenants[activeWorkspaceId] : null;
  const isAccountantReadOnly = Boolean(
    accountantSession &&
      !accountantSession.permissions.includes('Review & Post Journals') &&
      !accountantSession.permissions.includes('Audit Project WIP & Journals') &&
      !accountantSession.permissions.includes('Reconcile Bank Feeds')
  );
  const canAccountantReconcile = Boolean(
    !accountantSession || accountantSession.permissions.includes('Reconcile Bank Feeds')
  );
  const canAccountantCreateEntries = Boolean(
    !accountantSession ||
      accountantSession.permissions.includes('Review & Post Journals') ||
      accountantSession.permissions.includes('Audit Project WIP & Journals')
  );

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Switch between direct company workspaces or the Accounting Firm Practice
  const handleSelectWorkspace = (workspaceId, guestSession = null, initialNav = null) => {
    setActiveWorkspaceId(workspaceId);
    setAccountantSession(guestSession);
    setSwitcherOpen(false);
    setMobileMenuOpen(false);
    setLedgerFilter('All');
    setLedgerSearch('');
    setSelectedPropertyFilter('All');
    setAuthScreenMode('app');

    if (workspaceId === 'sterling-vance-practice') {
      setActiveNav(initialNav || 'practice_overview');
      triggerToast('Switched to Sterling & Vance LLP Independent Practice Portal');
    } else {
      setActiveNav(initialNav || 'dashboard');
      const targetName = tenants[workspaceId]?.name || workspaceId;
      if (guestSession) {
        triggerToast(`Opened ${targetName} in Practice Session (${guestSession.permissionLevel})`);
      } else {
        triggerToast(`Switched workspace to ${targetName}`);
      }
    }
  };

  // Toggle Bank Feed Reconciliation Match
  const handleToggleReconcile = (feedId) => {
    if (isPracticeWorkspace) return;
    if (!canAccountantReconcile) {
      triggerToast('Action restricted: Your external accountant role has Read-Only Audit permissions.');
      return;
    }
    setTenants((prev) => {
      const tenant = prev[activeWorkspaceId];
      const updatedFeed = tenant.bankFeed.map((item) =>
        item.id === feedId ? { ...item, matched: !item.matched } : item
      );
      return {
        ...prev,
        [activeWorkspaceId]: {
          ...tenant,
          bankFeed: updatedFeed
        }
      };
    });
    triggerToast('Bank feed reconciliation status updated in isolated ledger');
  };

  // Create New Invoice or Bill in Active Tenant
  const handleCreateDocument = (e) => {
    e.preventDefault();
    if (!newDocParty.trim() || !newDocAmount || isPracticeWorkspace) return;
    if (!canAccountantCreateEntries) {
      triggerToast('Action restricted: Write permissions not granted by client owner.');
      return;
    }
    const prefix = newDocType === 'Invoice' ? 'INV' : 'BILL';
    const code =
      activeWorkspaceId === 'vanguard-estates'
        ? 'VE'
        : activeWorkspaceId === 'apex-civil'
        ? 'AC'
        : activeWorkspaceId === 'horizon-logistics'
        ? 'HL'
        : 'MT';
    const newEntry = {
      id: `${prefix}-${code}-${Math.floor(1000 + Math.random() * 9000)}`,
      type: newDocType,
      party: newDocParty.trim(),
      date: '2026-12-02',
      dueDate: newDocDueDate,
      amount: parseFloat(newDocAmount),
      status: newDocType === 'Invoice' ? 'Unpaid' : 'Draft'
    };

    setTenants((prev) => ({
      ...prev,
      [activeWorkspaceId]: {
        ...prev[activeWorkspaceId],
        invoices: [newEntry, ...prev[activeWorkspaceId].invoices]
      }
    }));

    setNewDocParty('');
    setNewDocAmount('');
    setQuickModalOpen(false);
    triggerToast(`Created ${newEntry.id} (${formatCurrency(newEntry.amount)}) in ${currentTenant.name}`);
  };

  // Toggle External Accountant Permissions in Company Settings
  const handleToggleAccountantPerm = (perm) => {
    if (isPracticeWorkspace) return;
    setTenants((prev) => {
      const tenant = prev[activeWorkspaceId];
      const exists = tenant.accountantAccess.grantedPermissions.includes(perm);
      const updated = exists
        ? tenant.accountantAccess.grantedPermissions.filter((p) => p !== perm)
        : [...tenant.accountantAccess.grantedPermissions, perm];
      return {
        ...prev,
        [activeWorkspaceId]: {
          ...tenant,
          accountantAccess: {
            ...tenant.accountantAccess,
            grantedPermissions: updated
          }
        }
      };
    });
    triggerToast('Updated external accounting firm access permissions');
  };

  // Accept Pending Client Invitation in Firm Practice & Add to Active Directory
  const handleAcceptInvite = (invite) => {
    const newClientRecord = {
      tenantId: invite.tenantId,
      name: invite.companyName,
      businessType: invite.businessType,
      badgeColor: invite.badgeColor,
      closeStatus: 'Onboarding (100%)',
      draftEntries: 1,
      unreconciledLines: 1,
      overdueInvoices: 0,
      assignedStaff: 'Claire Vance, CPA',
      permissions: invite.permissions,
      permissionLevel: invite.permissionLevel,
      lastActivity: 'Just now'
    };

    setPracticeData((prev) => ({
      ...prev,
      pendingInvites: prev.pendingInvites.filter((i) => i.id !== invite.id),
      clients: [newClientRecord, ...prev.clients],
      kpis: prev.kpis.map((k, idx) =>
        idx === 0
          ? {
              ...k,
              value: `${prev.clients.length + 1} Active`,
              delta: '0 Pending'
            }
          : k
      )
    }));
    triggerToast(`Accepted engagement: ${invite.companyName} added to Client Directory`);
  };

  const handleDeclineInvite = (invite) => {
    setPracticeData((prev) => ({
      ...prev,
      pendingInvites: prev.pendingInvites.filter((i) => i.id !== invite.id)
    }));
    triggerToast(`Declined invitation from ${invite.companyName}`);
  };

  // Reassign Staff Partner to a Client in Practice Team View
  const handleAssignClientStaff = (tenantId, newStaffName) => {
    setPracticeData((prev) => ({
      ...prev,
      clients: prev.clients.map((c) =>
        c.tenantId === tenantId ? { ...c, assignedStaff: newStaffName } : c
      )
    }));
    triggerToast(`Assigned ${newStaffName} to client engagement`);
  };

  // Compute Dynamic Sidebar Items for Active Tenant & Role
  const sidebarGroups = useMemo(() => {
    if (isPracticeWorkspace) {
      const grouped = {};
      PRACTICE_NAV.forEach((item) => {
        if (!grouped[item.section]) grouped[item.section] = [];
        grouped[item.section].push(item);
      });
      return grouped;
    }

    // Login and workspace selection render before a tenant is selected.
    if (!currentTenant) return {};

    // Filter enabled modules based on business type and active role/accountant permissions
    let allowedModules = [...currentTenant.enabledModules];
    if (accountantSession) {
      // External accountants see Dashboard + Financial & Accounting modules allowed by client owner
      allowedModules = allowedModules.filter((m) => {
        if (m === 'dashboard' || m === 'accounting') return true;
        if (m === 'banking') return accountantSession.permissions.includes('Reconcile Bank Feeds') || accountantSession.permissions.includes('View Financial Reports');
        if (m === 'invoices_bills') return accountantSession.permissions.includes('Review & Post Journals') || accountantSession.permissions.includes('Audit Project WIP & Journals') || accountantSession.permissions.includes('View Financial Reports');
        return false;
      });
    }

    const grouped = {};
    allowedModules.forEach((modKey) => {
      const def = MODULE_DEFINITIONS[modKey];
      if (!def) return;
      if (!grouped[def.section]) grouped[def.section] = [];
      grouped[def.section].push(def);
    });
    return grouped;
  }, [isPracticeWorkspace, currentTenant, accountantSession]);

  // Keyboard shortcut Cmd+K / Ctrl+K for Search
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  async function openOrganizationWorkspace(org) {
    setSelectedOrganization(org);
    setActiveWorkspaceId(org.id);
    setActiveNav('dashboard');
    setWorkspaceLoading(true);
    setWorkspaceSummary(null);
    setAuthScreenMode('connected');
    setLoginError('');
    window.sessionStorage.setItem('leznard:selectedOrganizationId', String(org.id));

    const metricDefinitions = {
      real_estate: [
        { key: 'properties', label: 'Properties', path: '/properties/', permission: 'properties.property.view' },
        { key: 'units', label: 'Units', path: '/units/', permission: 'properties.property.view' },
        { key: 'tenancies', label: 'Tenancies', path: '/tenancies/', permission: 'properties.lease.view' },
        { key: 'invoices', label: 'Sales invoices', path: '/sales-invoices/', permission: 'sales.invoice.view' },
        { key: 'bills', label: 'Purchase bills', path: '/purchase-bills/', permission: 'purchases.bill.view' },
        { key: 'bankAccounts', label: 'Bank accounts', path: '/bank-accounts/', permission: 'banking.account.view' }
      ],
      construction: [
        { key: 'projects', label: 'Projects', path: '/projects/', permission: 'construction.project.view' },
        { key: 'invoices', label: 'Sales invoices', path: '/sales-invoices/', permission: 'sales.invoice.view' },
        { key: 'bills', label: 'Purchase bills', path: '/purchase-bills/', permission: 'purchases.bill.view' },
        { key: 'bankAccounts', label: 'Bank accounts', path: '/bank-accounts/', permission: 'banking.account.view' }
      ],
      general_business: [
        { key: 'contacts', label: 'Contacts', path: '/contacts/', permission: 'contacts.contact.view' },
        { key: 'inventoryItems', label: 'Inventory items', path: '/inventory/items/', permission: 'inventory.item.view' },
        { key: 'stockBalances', label: 'Stock balances', path: '/inventory/stock-balances/', permission: 'inventory.stock.view' },
        { key: 'invoices', label: 'Sales invoices', path: '/sales-invoices/', permission: 'sales.invoice.view' },
        { key: 'bills', label: 'Purchase bills', path: '/purchase-bills/', permission: 'purchases.bill.view' },
        { key: 'bankAccounts', label: 'Bank accounts', path: '/bank-accounts/', permission: 'banking.account.view' }
      ],
      logistics: [
        { key: 'contacts', label: 'Contacts', path: '/contacts/', permission: 'contacts.contact.view' },
        { key: 'inventoryItems', label: 'Inventory items', path: '/inventory/items/', permission: 'inventory.item.view' },
        { key: 'stockBalances', label: 'Stock balances', path: '/inventory/stock-balances/', permission: 'inventory.stock.view' },
        { key: 'invoices', label: 'Sales invoices', path: '/sales-invoices/', permission: 'sales.invoice.view' },
        { key: 'bills', label: 'Purchase bills', path: '/purchase-bills/', permission: 'purchases.bill.view' },
        { key: 'bankAccounts', label: 'Bank accounts', path: '/bank-accounts/', permission: 'banking.account.view' }
      ],
      accounting_firm: [
        { key: 'clientInvitations', label: 'Client invitations', path: '/accountant-invitations/list/', permission: 'access.user.invite' }
      ],
      other: [
        { key: 'invoices', label: 'Sales invoices', path: '/sales-invoices/', permission: 'sales.invoice.view' },
        { key: 'bills', label: 'Purchase bills', path: '/purchase-bills/', permission: 'purchases.bill.view' },
        { key: 'bankAccounts', label: 'Bank accounts', path: '/bank-accounts/', permission: 'banking.account.view' }
      ]
    };

    try {
      const me = await apiRequest('/me/', { organizationId: org.id });
      const permissions = me.permissions || [];
      const canManageOrganization = permissions.includes('*') || permissions.includes('access.role.manage');
      const specs = (metricDefinitions[org.business_type] || metricDefinitions.other).filter((item) =>
        !item.permission || permissions.includes('*') || permissions.includes(item.permission)
      );
      const requests = await Promise.allSettled([
        canManageOrganization
          ? apiRequest('/organizations/current/', { organizationId: org.id })
          : Promise.resolve(null),
        ...specs.map((item) => apiRequest(item.path, { organizationId: org.id }))
      ]);
      const profileResult = requests[0];
      const count = (value) => {
        if (Number.isInteger(value?.count)) return value.count;
        if (Number.isInteger(value?.total)) return value.total;
        if (Array.isArray(value)) return value.length;
        if (Array.isArray(value?.results)) return value.results.length;
        for (const key of ['items', 'entries', 'accounts', 'records', 'data']) {
          if (Array.isArray(value?.[key])) return value[key].length;
        }
        return value && typeof value === 'object' ? 1 : 0;
      };
      const apiErrors = [];
      const metrics = specs.map((spec, index) => {
        const result = requests[index + 1];
        if (result.status === 'rejected') {
          apiErrors.push({ endpoint: spec.path, message: result.reason?.message || 'Request failed' });
          return { key: spec.key, label: spec.label, value: null };
        }
        return { key: spec.key, label: spec.label, value: count(result.value) };
      });
      if (profileResult.status === 'rejected') {
        apiErrors.push({ endpoint: '/organizations/current/', message: profileResult.reason?.message || 'Request failed' });
      }
      setWorkspaceSummary({
        me,
        profile: profileResult.status === 'fulfilled' ? profileResult.value : null,
        apiErrors,
        metrics
      });
    } catch (error) {
      setWorkspaceSummary({ error: error.message || 'Unable to load this organization.' });
    } finally {
      setWorkspaceLoading(false);
    }
  }
  // Restore the authenticated session and the last selected organization.
  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const result = await apiRequest('/me/');
        if (!active) return;
        const memberships = result.organizations || [];
        setCurrentUser({ email: result.email, full_name: result.full_name });
        setOrganizations(memberships);

        const savedOrganizationId = window.sessionStorage.getItem('leznard:selectedOrganizationId');
        const savedOrganization = memberships.find((org) => String(org.id) === savedOrganizationId);
        if (savedOrganization) {
          await openOrganizationWorkspace(savedOrganization);
        } else {
          window.sessionStorage.removeItem('leznard:selectedOrganizationId');
          setAuthScreenMode('portal');
        }
      } catch (error) {
        if (error.status !== 401 && error.status !== 403) {
          setLoginError(error.message || 'Unable to restore your Leznard session.');
        }
        window.sessionStorage.removeItem('leznard:selectedOrganizationId');
      } finally {
        if (active) setAuthChecking(false);
      }
    }
    restoreSession();
    return () => { active = false; };
  }, []);

  // ==========================================================================
  // 5. AUTHENTICATION & ORGANIZATION PORTAL SCREENS (LOGIN & WORKSPACE PICKER)
  // ==========================================================================

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-sm text-slate-500">
        Checking your secure Leznard session…
      </div>
    );
  }

  if (authScreenMode === 'login') {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex flex-col lg:flex-row font-sans text-slate-900">
        {/* Left Brand Architectural Panel */}
        <div className="lg:w-5/12 bg-[#19112B] text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-purple-600 flex items-center justify-center font-bold text-lg tracking-tight shadow-md">
                L
              </div>
              <span className="text-xl font-bold tracking-wider">LEZNARD</span>
            </div>
            <div className="mt-14">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-purple-950/90 text-purple-200 border border-purple-700/50">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Multi-Tenant Enterprise Cloud
              </span>
              <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight mt-5 leading-tight">
                Financial precision tailored to your industry.
              </h1>
              <p className="text-purple-200/80 text-sm mt-4 leading-relaxed max-w-md">
                Isolated workspaces for Real Estate portfolios, Civil & Building Construction, Commercial Trading, and Chartered Accounting Practices.
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-12 pt-8 border-t border-purple-900/60 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-purple-900/70 flex items-center justify-center shrink-0 mt-0.5">
                <Lock className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Strict Tenant Ledger Isolation</p>
                <p className="text-xs text-purple-300/75 mt-0.5">
                  Each entity maintains its own chart of accounts, permissions, and operational workflows.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-8 shadow-xs">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold text-slate-900">Sign in to Leznard</h2>
              <p className="text-sm text-slate-500 mt-1">
                Enter your credentials to access your authorized organizations.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLoginBusy(true);
                setLoginError('');
                try {
                  const result = await apiRequest('/login/', { method: 'POST', body: { email: loginEmail, password: loginPassword } });
                  setCurrentUser(result.user || null);
                  setOrganizations(result.organizations || []);
                  setAuthScreenMode('portal');
                } catch (error) {
                  setLoginError(error.message || 'Unable to sign in. Check your credentials and API connection.');
                } finally {
                  setLoginBusy(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Work Email
                </label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Password
                  </label>
                  <span className="text-xs text-slate-400">SSO / Passkey (planned)</span>
                </div>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                  required
                />
              </div>

              {loginError && <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{loginError}</p>}
              <button
                type="submit"
                disabled={loginBusy}
                className="w-full py-2.5 px-4 bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                {loginBusy ? 'Signing in…' : 'Continue to Workspace Selector'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-slate-600">
              <span>New to Leznard? <Link href="/register" className="font-semibold text-purple-700 hover:text-purple-900 hover:underline">Create your account</Link></span>
              <Link href="/tenant-portal" className="font-semibold text-purple-700 hover:text-purple-900 hover:underline">Tenant portal</Link>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Organization-level access controls</span>
              <span className="text-slate-400">Secure session sign-in</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (authScreenMode === 'portal') {
    return (
      <div className="min-h-screen bg-[#F7F8FA] font-sans text-slate-900 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#19112B] text-white flex items-center justify-center font-bold">
              L
            </div>
            <span className="font-bold tracking-wider text-slate-900">LEZNARD</span>
            <span className="text-slate-300">|</span>
            <span className="text-xs font-medium text-slate-500">Organization & Practice Directory</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">{currentUser?.email || ''}</span>
            <button
              onClick={async () => {
                setLoginError('');
                try {
                  await apiRequest('/logout/', { method: 'POST' });
                  window.sessionStorage.removeItem('leznard:selectedOrganizationId');
                  setCurrentUser(null);
                  setOrganizations([]);
                  setSelectedOrganization(null);
                  setActiveWorkspaceId(null);
                  setWorkspaceSummary(null);
                  setAuthScreenMode('login');
                } catch (error) {
                  setLoginError(error.message || 'Sign out failed. Your session is still active.');
                }
              }}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-white cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="max-w-5xl w-full mx-auto px-6 py-12">
          {loginError && <p role="alert" className="mb-5 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{loginError}</p>}
          <div className="mb-8">
            <h1 className="text-2xl font-semibold text-slate-900">Select a Workspace</h1>
            <p className="text-sm text-slate-500 mt-1">
              Operating businesses and Accounting Firm Practices are architecturally separated. Select an isolated workspace below.
            </p>
          </div>

          <div className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Your authorized organizations
          </div>
          {organizations.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
              <Building2 className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-900">No organizations available</h3>
              <p className="text-sm text-slate-500 mt-1">Your account does not currently have an active organization membership.</p>
              <Link href="/tenant-portal" className="mt-4 inline-flex rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800">Open tenant portal</Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {organizations.map((org) => (
                <button
                  key={org.id}
                  type="button"
                  onClick={() => openOrganizationWorkspace(org)}
                  className="bg-white rounded-xl border border-slate-200 hover:border-purple-500 p-5 shadow-xs hover:shadow-md transition-all text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[11px] font-medium px-2.5 py-1 rounded-full border bg-purple-50 text-purple-800 border-purple-200">
                      <Building2 className="w-3.5 h-3.5" /> Organization workspace
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-slate-400" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-4">{org.name}</h3>
                  <p className="text-xs text-slate-500 mt-1">Open your isolated company workspace</p>
                  <div className="mt-5 pt-4 border-t border-slate-100 text-xs font-semibold text-purple-700">Open workspace →</div>
                </button>
              ))}
            </div>
          )}
        </main>
      </div>
    );
  }

  if (authScreenMode === 'connected') {
    const metrics = workspaceSummary?.metrics || [];
    const businessType = workspaceSummary?.profile?.business_type || selectedOrganization?.business_type || 'general_business';
    const labels = { real_estate: 'Real Estate & Property Management', construction: 'Construction & Civil Engineering', general_business: 'General Business & Trading', logistics: 'Logistics & Transportation', accounting_firm: 'Accounting Firm', other: 'Other Business' };
    const modules = {
      real_estate: ['dashboard','properties','tenancies','rent_mgmt','maintenance','invoices_bills','banking','accounting','settings'],
      construction: ['dashboard','projects','boq_wbs','materials_stores','subcontractors','invoices_bills','banking','accounting','settings'],
      general_business: ['dashboard','inventory_trade','invoices_bills','banking','accounting','settings'],
      logistics: ['dashboard','inventory_trade','invoices_bills','banking','accounting','settings'],
      accounting_firm: ['dashboard','invoices_bills','banking','accounting','settings'],
      other: ['dashboard','invoices_bills','banking','accounting','settings']
    };
    const permissions = workspaceSummary?.me?.permissions || [];
    const modulePermissions = {
      properties: ['properties.property.view'],
      tenancies: ['properties.lease.view'],
      rent_mgmt: ['properties.lease.view'],
      maintenance: ['properties.maintenance.view'],
      invoices_bills: ['sales.invoice.view', 'purchases.bill.view'],
      banking: ['banking.account.view', 'banking.reconciliation.view'],
      accounting: ['accounting.account.view', 'accounting.journal.view', 'accounting.ledger.view'],
      projects: ['construction.project.view'],
      boq_wbs: ['construction.project.view'],
      materials_stores: ['inventory.item.view', 'inventory.store.view', 'inventory.stock.view'],
      subcontractors: ['construction.project.view'],
      inventory_trade: ['inventory.item.view', 'inventory.stock.view'],
      settings: ['access.role.manage']
    };
    const visibleModules = (modules[businessType] || modules.other).filter((key) => {
      const required = modulePermissions[key];
      return !required || permissions.includes('*') || required.some((permission) => permissions.includes(permission));
    });
    const groups = visibleModules.reduce((acc,key) => {
      const item = MODULE_DEFINITIONS[key];
      if (item) (acc[item.section] ||= []).push(item);
      return acc;
    }, {});
    const activeModule = Object.values(groups).flat().find(item => item.id === activeNav);
    const profile = workspaceSummary?.profile || {};
    const orgName = selectedOrganization?.name || profile.name || 'Organization workspace';
    const countText = value => value == null ? '—' : value.toLocaleString();
    const businessIcon = businessType === 'real_estate' ? <Building2 className="w-4 h-4 text-purple-200" /> : businessType === 'construction' ? <HardHat className="w-4 h-4 text-amber-300" /> : businessType === 'accounting_firm' ? <Calculator className="w-4 h-4 text-emerald-300" /> : <Briefcase className="w-4 h-4 text-emerald-300" />;

    return (
      <div className="min-h-screen bg-[#F7F8FA] text-slate-900 font-sans flex overflow-x-hidden">
        {mobileMenuOpen && <button aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden" />}
        <aside className={`fixed lg:static inset-y-0 left-0 z-50 bg-[#19112B] text-white flex flex-col transition-all duration-200 border-r border-purple-950/80 ${sidebarCollapsed ? 'w-20' : 'w-64'} ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
          <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2.5"><div className="w-8 h-8 rounded-lg bg-purple-600 flex items-center justify-center font-bold">L</div>{!sidebarCollapsed && <span className="font-bold tracking-wider">LEZNARD</span>}</div>
            <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="hidden lg:flex p-1.5 rounded-lg text-purple-300 hover:text-white hover:bg-white/10" title="Collapse or expand sidebar"><ChevronLeft className={`w-4 h-4 ${sidebarCollapsed ? 'rotate-180' : ''}`} /></button>
            <button onClick={() => setMobileMenuOpen(false)} className="lg:hidden p-1.5 text-purple-300"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-3 border-b border-white/10">
            <button onClick={() => { setWorkspaceSummary(null); setAuthScreenMode('portal'); setActiveNav('dashboard'); }} className="w-full border border-white/10 rounded-xl p-2.5 flex items-center gap-2.5 bg-white/[0.07] hover:bg-white/[0.12] text-left">
              <div className="w-8 h-8 rounded-lg border border-purple-400/30 bg-purple-600/40 flex items-center justify-center shrink-0">{businessIcon}</div>
              {!sidebarCollapsed && <div className="min-w-0 flex-1"><div className="text-xs font-semibold text-white truncate">{orgName}</div><div className="text-[11px] text-purple-300/80 truncate">{labels[businessType] || labels.other}</div></div>}
              {!sidebarCollapsed && <ChevronDown className="w-4 h-4 text-purple-300" />}
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {Object.entries(groups).map(([section,items]) => <div key={section}>
              {!sidebarCollapsed && <div className="px-2.5 mb-2 text-[10px] font-semibold uppercase tracking-wider text-purple-300/60">{section}</div>}
              <div className="space-y-1">{items.map(item => { const Icon=item.icon; return <button key={item.id} onClick={() => {setActiveNav(item.id);setMobileMenuOpen(false);}} title={sidebarCollapsed ? item.label : undefined} className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium text-left ${activeNav===item.id?'bg-purple-600 text-white shadow-xs':'text-purple-200/80 hover:text-white hover:bg-white/[0.07]'}`}><Icon className="w-4 h-4 shrink-0" />{!sidebarCollapsed && <span>{item.label}</span>}</button>;})}</div>
            </div>)}
          </nav>
          <div className="p-3 border-t border-white/10"><div className="flex items-center gap-2.5 px-2 py-2"><div className="w-8 h-8 rounded-full bg-purple-700 flex items-center justify-center text-xs font-semibold">{(currentUser?.full_name || currentUser?.email || 'U').slice(0,1).toUpperCase()}</div>{!sidebarCollapsed && <div className="min-w-0"><div className="text-xs text-white font-medium truncate">{currentUser?.full_name || 'Leznard user'}</div><div className="text-[11px] text-purple-300/70 truncate">{currentUser?.email || ''}</div></div>}</div></div>
        </aside>

        <div className="min-w-0 flex-1 flex flex-col">
          <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0"><button onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600"><Menu className="w-4 h-4" /></button><div className="min-w-0"><p className="text-xs text-slate-500">Organization workspace</p><p className="text-sm font-semibold truncate">{orgName}</p></div></div>
            <div className="flex items-center gap-2 shrink-0">
              {businessType === 'accounting_firm' && <Link href="/accounting-practice" className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-800 hover:bg-purple-100">Open firm workspace</Link>}
              <button onClick={() => {setWorkspaceSummary(null);setAuthScreenMode('portal');setActiveNav('dashboard');}} className="text-xs font-medium text-slate-600 px-3 py-2 rounded-lg border border-slate-200 bg-white">Switch workspace</button>
              <button onClick={async()=>{setLoginError('');try{await apiRequest('/logout/',{method:'POST'});window.sessionStorage.removeItem('leznard:selectedOrganizationId');setCurrentUser(null);setOrganizations([]);setSelectedOrganization(null);setActiveWorkspaceId(null);setWorkspaceSummary(null);setAuthScreenMode('login');}catch(error){setLoginError(error.message||'Sign out failed. Your session is still active.');}}} className="text-xs font-medium text-white bg-purple-700 hover:bg-purple-800 rounded-lg px-3 py-2">Sign out</button>
            </div>
          </header>
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
            {loginError && <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{loginError}</p>}
            {workspaceLoading ? <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">Loading organization data…</div> : workspaceSummary?.error ? <div role="alert" className="bg-rose-50 border border-rose-200 rounded-xl p-5 text-sm text-rose-800">{workspaceSummary.error}</div> : activeNav === 'dashboard' ? <>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4"><div><div className="flex flex-wrap items-center gap-2.5"><h1 className="text-xl sm:text-2xl font-semibold">{orgName}</h1><span className="px-2.5 py-0.5 rounded-full text-xs font-medium border bg-purple-100 text-purple-800 border-purple-200">{labels[businessType] || labels.other}</span></div><p className="text-xs sm:text-sm text-slate-500 mt-1">{profile.legal_name || orgName} • Isolated organization workspace</p></div><span className="text-xs text-slate-500">Live data from your selected organization</span></div>
              {workspaceSummary?.apiErrors?.length>0 && <div role="status" className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900"><p className="font-semibold">Some organization data could not be loaded.</p><ul className="list-disc pl-5 mt-2 space-y-1">{workspaceSummary.apiErrors.map(item=><li key={item.endpoint}>{item.endpoint}: {item.message}</li>)}</ul></div>}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">{metrics.map(({key,label,value})=><div key={key} className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs"><p className="text-xs font-medium text-slate-500">{label}</p><p className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">{countText(value)}</p><p className="text-xs text-slate-400 mt-1">Records in this organization</p></div>)}</section>
              <section className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs"><h2 className="text-sm font-semibold">Organization details</h2><dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 text-sm"><div><dt className="text-xs text-slate-500">Legal name</dt><dd className="font-medium mt-1">{profile.legal_name||'—'}</dd></div><div><dt className="text-xs text-slate-500">Country</dt><dd className="font-medium mt-1">{profile.country||'—'}</dd></div><div><dt className="text-xs text-slate-500">Base currency</dt><dd className="font-medium mt-1">{profile.base_currency||'—'}</dd></div><div><dt className="text-xs text-slate-500">Fiscal year starts</dt><dd className="font-medium mt-1">{profile.fiscal_year_start_month?`Month ${profile.fiscal_year_start_month}`:'—'}</dd></div></dl></div><div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs"><h2 className="text-sm font-semibold">Access & security</h2><p className="text-xs text-slate-500 mt-2">Your workspace is isolated by the selected organization context.</p><p className="text-xs text-slate-500 mt-4">Permissions returned by the API</p><div className="flex flex-wrap gap-1.5 mt-2">{(workspaceSummary?.me?.permissions||[]).length?workspaceSummary.me.permissions.map(permission=><span key={permission} className="text-[11px] rounded-md bg-purple-50 text-purple-800 border border-purple-100 px-2 py-1">{permission}</span>):<span className="text-xs text-slate-400">No permission details returned</span>}</div></div></section>
            </> : <WorkspaceModuleView organizationId={selectedOrganization?.id} moduleId={activeNav} title={activeModule?.label} permissions={permissions} />}
          </main>
        </div>
      </div>
    );
  }

  const filteredLedger = !isPracticeWorkspace
    ? currentTenant.invoices.filter((item) => {
        const matchesType =
          ledgerFilter === 'All' ||
          (ledgerFilter === 'Invoices' && item.type === 'Invoice') ||
          (ledgerFilter === 'Bills' && item.type === 'Bill') ||
          (ledgerFilter === 'Overdue' && item.status === 'Overdue');
        const matchesQuery =
          item.id.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
          item.party.toLowerCase().includes(ledgerSearch.toLowerCase());
        return matchesType && matchesQuery;
      })
    : [];

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 font-sans flex overflow-x-hidden">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden"
        />
      )}

      {/* ==================================================================== */}
      {/* DEEP VIOLET SIDEBAR NAVIGATION                                       */}
      {/* ==================================================================== */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 bg-[#19112B] text-white flex flex-col transition-all duration-200 border-r border-purple-950/80 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-purple-600 flex items-center justify-center font-bold text-base shrink-0 shadow-xs">
              L
            </div>
            {!sidebarCollapsed && (
              <span className="font-bold tracking-wider text-base text-white">LEZNARD</span>
            )}
          </div>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden lg:flex p-1.5 rounded-lg text-purple-300 hover:text-white hover:bg-white/10 cursor-pointer"
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            <ChevronLeft className={`w-4 h-4 transition-transform ${sidebarCollapsed ? 'rotate-180' : ''}`} />
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-purple-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* MULTI-COMPANY & PRACTICE SWITCHER DROPDOWN */}
        <div className="p-3 border-b border-white/10 relative">
          <button
            onClick={() => setSwitcherOpen(!switcherOpen)}
            className={`w-full border rounded-xl p-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left ${
              isPracticeWorkspace
                ? 'bg-emerald-950/60 hover:bg-emerald-900/60 border-emerald-500/40'
                : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/10'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 text-white ${
                  isPracticeWorkspace
                    ? 'bg-emerald-600/40 border-emerald-400/40'
                    : 'bg-purple-600/40 border-purple-400/30'
                }`}
              >
                {isPracticeWorkspace ? (
                  <Calculator className="w-4 h-4 text-emerald-300" />
                ) : currentTenant.type === 'real_estate' ? (
                  <Building2 className="w-4 h-4 text-purple-200" />
                ) : currentTenant.type === 'construction' ? (
                  <HardHat className="w-4 h-4 text-amber-300" />
                ) : (
                  <Briefcase className="w-4 h-4 text-emerald-300" />
                )}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">
                    {isPracticeWorkspace ? practiceData.name : currentTenant.name}
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      isPracticeWorkspace ? 'text-emerald-300 font-medium' : 'text-purple-300/80'
                    }`}
                  >
                    {isPracticeWorkspace ? 'Practice Portal • Multi-Client' : currentTenant.typeLabel}
                  </div>
                </div>
              )}
            </div>
            {!sidebarCollapsed && <ChevronDown className="w-4 h-4 text-purple-300 shrink-0" />}
          </button>

          {/* Architecturally Separated Switcher Popover Menu */}
          {switcherOpen && (
            <div className="absolute left-3 right-3 top-full mt-1.5 bg-[#22173B] border border-purple-700/60 rounded-xl shadow-2xl z-50 p-2.5 text-xs min-w-[270px]">
              {/* Section 1: Accounting Firm Practice Portal */}
              <div className="px-2 py-1 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  Accounting Practice Portal
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-500/30">
                  Firm Hub
                </span>
              </div>
              <Link
                href="/accounting-practice"
                onClick={() => { setSwitcherOpen(false); setMobileMenuOpen(false); }}
                className="w-full flex items-center justify-between px-2.5 py-2.5 rounded-lg text-left transition-colors cursor-pointer mt-1 border bg-emerald-950/50 text-emerald-100 border-emerald-700/40 hover:bg-emerald-900/60"
              >
                <div className="min-w-0 pr-2">
                  <div className="font-semibold truncate">Open firm workspace</div>
                  <div className="text-[10px] opacity-85 truncate">
                    Live client invitations and access
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              </Link>

              <div className="my-2.5 border-t border-white/10" />

              {/* Section 2: Isolated Business Organizations */}
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-purple-300/75">
                Business Organizations (Isolated Ledgers)
              </div>
              <div className="space-y-1 mt-1">
                {Object.values(tenants).map((t) => {
                  const isSelected = activeWorkspaceId === t.id && !accountantSession;
                  return (
                    <button
                      key={t.id}
                      onClick={() => handleSelectWorkspace(t.id, null)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-purple-600 text-white' : 'text-purple-100 hover:bg-white/10'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-medium truncate">{t.name}</div>
                        <div className="text-[10px] opacity-75 truncate">{t.typeLabel}</div>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="my-2 border-t border-white/10" />
              <button
                onClick={() => {
                  setSwitcherOpen(false);
                  setAuthScreenMode('portal');
                }}
                className="w-full px-2.5 py-2 rounded-lg text-purple-200 hover:text-white hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Open Full Workspace Gate</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Dynamic Module Navigation List */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {Object.entries(sidebarGroups).map(([sectionName, items]) => (
            <div key={sectionName}>
              {!sidebarCollapsed && (
                <div className="px-2.5 mb-2 text-[10px] font-semibold uppercase tracking-wider text-purple-300/60">
                  {sectionName}
                </div>
              )}
              <div className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveNav(item.id);
                        setMobileMenuOpen(false);
                      }}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'text-purple-200/80 hover:text-white hover:bg-white/[0.07]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-purple-300/80'}`} />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Active Role & Permission Footer Badge */}
        <div className="p-3 border-t border-white/10 bg-black/20">
          {!sidebarCollapsed ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-purple-300/70 font-semibold">
                  Active Role
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
              </div>
              <div className="text-xs font-medium text-white truncate">
                {accountantSession
                  ? `${accountantSession.accountantName} (External)`
                  : isPracticeWorkspace
                  ? practiceData.role
                  : currentTenant.defaultRole}
              </div>
              <button
                onClick={() => setAuthScreenMode('login')}
                className="w-full mt-1 py-1.5 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-purple-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                Switch Account / Login View
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthScreenMode('login')}
              title="Login / Account Preview"
              className="w-full flex justify-center py-2 text-purple-300 hover:text-white cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* ==================================================================== */}
      {/* MAIN WORKSPACE CANVAS                                                */}
      {/* ==================================================================== */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* ACCOUNTANT GUEST BANNER (Shown ONLY when an accountant enters a client workspace) */}
        {accountantSession && !isPracticeWorkspace && (
          <div className="bg-emerald-950 text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs border-b border-emerald-700">
            <div className="flex items-center gap-2.5">
              <span className="px-2 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/40 font-semibold text-emerald-200">
                PRACTICE SESSION
              </span>
              <span>
                Viewing <strong>{currentTenant.name}</strong> as External Accountant (
                <strong className="text-emerald-200">{accountantSession.permissionLevel}</strong>)
              </span>
            </div>
            <button
              onClick={() => handleSelectWorkspace('sterling-vance-practice', null)}
              className="px-3 py-1 rounded-md bg-white text-emerald-950 font-semibold hover:bg-emerald-50 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Return to {accountantSession.firmName} Practice
            </button>
          </div>
        )}

        {/* TOP HEADER BAR */}
        <header className="h-16 bg-white border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Search Bar Trigger */}
            <button
              onClick={() => setSearchModalOpen(true)}
              className="flex items-center justify-between gap-6 px-3.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-slate-100/80 text-slate-500 text-xs w-48 sm:w-72 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  {isPracticeWorkspace ? 'Search client entities, staff...' : `Search ${currentTenant.name}...`}
                </span>
              </span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 bg-white border border-slate-200 rounded">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Date Range Selector */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-purple-600" />
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="bg-transparent focus:outline-none cursor-pointer"
              >
                <option>Dec 1 – Dec 31, 2026</option>
                <option>Q4 2026 (Oct – Dec)</option>
                <option>FY 2026 Year-to-Date</option>
              </select>
            </div>

            {/* Context-Sensitive Quick Action Button */}
            {!isPracticeWorkspace ? (
              <button
                onClick={() => {
                  if (!canAccountantCreateEntries) {
                    triggerToast('Read-Only Audit scope: Posting new transactions is disabled by client owner.');
                    return;
                  }
                  setQuickModalOpen(true);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer ${
                  canAccountantCreateEntries
                    ? 'bg-purple-700 hover:bg-purple-800 text-white'
                    : 'bg-slate-100 text-slate-500 border border-slate-200'
                }`}
              >
                {canAccountantCreateEntries ? <Plus className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">
                  {!canAccountantCreateEntries
                    ? 'Read-Only Scope'
                    : currentTenant.type === 'real_estate'
                    ? 'New Rent / Bill'
                    : currentTenant.type === 'construction'
                    ? 'New IPC / Bill'
                    : 'New Invoice / Bill'}
                </span>
              </button>
            ) : (
              <button
                onClick={() => setActiveNav('practice_clients')}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Building className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Manage Client Portfolio</span>
              </button>
            )}

            {/* Notifications Bell */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                <span className="w-2 h-2 rounded-full bg-purple-600 absolute top-1.5 right-1.5" />
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-xl z-50 p-3 text-xs">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                    <span className="font-semibold text-slate-900">Workspace Alerts</span>
                    <span className="text-[11px] text-purple-700 font-medium">Isolated Feed</span>
                  </div>
                  <div className="space-y-2.5">
                    {isPracticeWorkspace ? (
                      <>
                        <div className="p-2 rounded-lg bg-purple-50/70 border border-purple-100">
                          <p className="font-medium text-slate-900">New Client Practice Invitation</p>
                          <p className="text-slate-600 mt-0.5">Horizon Cold-Chain Logistics invited Sterling & Vance LLP.</p>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-50">
                          <p className="font-medium text-slate-900">6 Draft Journals Ready</p>
                          <p className="text-slate-600 mt-0.5">Apex Civil & Structural Corp awaiting partner review.</p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-100">
                          <p className="font-medium text-slate-900">Bank Feed Synced</p>
                          <p className="text-slate-600 mt-0.5">
                            New statement lines imported for {currentTenant.name}.
                          </p>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-50">
                          <p className="font-medium text-slate-900">External Accountant Active</p>
                          <p className="text-slate-600 mt-0.5">
                            {currentTenant.accountantAccess.firmName} has {currentTenant.accountantAccess.grantedPermissions.length} active permissions.
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Avatar */}
            <button
              onClick={() => setAuthScreenMode('portal')}
              title="Open Workspace Directory"
              className="w-8 h-8 rounded-full bg-purple-100 border border-purple-200 text-purple-800 font-semibold text-xs flex items-center justify-center cursor-pointer"
            >
              CV
            </button>
          </div>
        </header>

        {/* ================================================================== */}
        {/* DYNAMIC WORKSPACE VIEWPORT                                         */}
        {/* ================================================================== */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {/* ============================================================== */}
          {/* A. DEDICATED ACCOUNTING FIRM PRACTICE WORKSPACE                */}
          {/* ============================================================== */}
          {isPracticeWorkspace && (
            <>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
                      {practiceData.name}
                    </h1>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-200">
                      Accounting Firm Practice Workspace
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                      {practiceData.registrationNo}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Multi-client practice portfolio, review & reconciliation queue, invitations & staff governance • {dateRange}
                  </p>
                </div>

                {/* Practice Sub-Navigation Quick Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setActiveNav('practice_queue')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-purple-400 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Review Queue ({practiceData.reviewQueue.length})
                  </button>
                  <button
                    onClick={() => setActiveNav('practice_invitations')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-500 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Client Invitations ({practiceData.pendingInvites.length})
                  </button>
                </div>
              </div>

              {/* Strict Client Data Isolation Notice Banner */}
              <div className="bg-purple-50/90 border border-purple-200/90 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-purple-950">
                <div className="flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-purple-700 shrink-0" />
                  <span>
                    <strong>Strict Ledger Isolation Enforced:</strong> Client financial statements and general ledgers are never consolidated into {practiceData.name}&apos;s workspace. Open any authorized client below to inspect or post within their isolated tenant.
                  </span>
                </div>
              </div>

              {/* Practice Operational KPIs (Never commingled client financials) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {practiceData.kpis.map((kpi, idx) => (
                  <div key={idx} className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                      <span>{kpi.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          kpi.positive ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {kpi.delta}
                      </span>
                    </div>
                    <div className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">{kpi.value}</div>
                    <div className="text-xs text-slate-500 mt-1">{kpi.subtext}</div>
                  </div>
                ))}
              </div>

              {/* 1. Client Company Directory Table */}
              {(activeNav === 'practice_overview' || activeNav === 'practice_clients') && (
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">Authorized Client Company Directory</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Enter a client&apos;s isolated workspace under the exact module & ledger permissions granted by the client owner.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={clientDirectorySearch}
                          onChange={(e) => setClientDirectorySearch(e.target.value)}
                          placeholder="Search client or partner..."
                          className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-48 sm:w-56 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                      </div>
                      <select
                        value={clientTypeFilter}
                        onChange={(e) => setClientTypeFilter(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none"
                      >
                        <option value="All">All Industries</option>
                        <option value="Real Estate">Real Estate</option>
                        <option value="Construction">Construction</option>
                        <option value="Trading">Trading & Logistics</option>
                      </select>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 px-5">Client Entity & Business Type</th>
                          <th className="py-3 px-4">Close Status</th>
                          <th className="py-3 px-4 text-right">Draft Journals</th>
                          <th className="py-3 px-4 text-right">Unreconciled</th>
                          <th className="py-3 px-4">Assigned Lead</th>
                          <th className="py-3 px-4">Granted Permission Scope</th>
                          <th className="py-3 px-5 text-right">Client Workspace</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {practiceData.clients
                          .filter((c) => {
                            const matchesQuery =
                              c.name.toLowerCase().includes(clientDirectorySearch.toLowerCase()) ||
                              c.assignedStaff.toLowerCase().includes(clientDirectorySearch.toLowerCase());
                            const matchesType =
                              clientTypeFilter === 'All' ||
                              (clientTypeFilter === 'Real Estate' && c.businessType.includes('Real Estate')) ||
                              (clientTypeFilter === 'Construction' && c.businessType.includes('Construction')) ||
                              (clientTypeFilter === 'Trading' &&
                                (c.businessType.includes('Trading') || c.businessType.includes('Logistics')));
                            return matchesQuery && matchesType;
                          })
                          .map((client) => (
                            <tr key={client.tenantId} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-4 px-5">
                                <div className="font-semibold text-slate-900 text-sm">{client.name}</div>
                                <div className="mt-1">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium border ${client.badgeColor}`}
                                  >
                                    {client.businessType}
                                  </span>
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                <span className="font-medium text-slate-800">{client.closeStatus}</span>
                                <div className="text-[11px] text-slate-400 mt-0.5">Updated {client.lastActivity}</div>
                              </td>
                              <td className="py-4 px-4 text-right tabular-nums">
                                <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 font-semibold">
                                  {client.draftEntries} drafts
                                </span>
                              </td>
                              <td className="py-4 px-4 text-right tabular-nums">
                                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold">
                                  {client.unreconciledLines} lines
                                </span>
                              </td>
                              <td className="py-4 px-4 text-slate-700 font-medium">{client.assignedStaff}</td>
                              <td className="py-4 px-4">
                                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                  {client.permissionLevel}
                                </span>
                              </td>
                              <td className="py-4 px-5 text-right">
                                <button
                                  onClick={() =>
                                    handleSelectWorkspace(client.tenantId, {
                                      firmName: practiceData.name,
                                      accountantName: client.assignedStaff,
                                      permissions: client.permissions,
                                      permissionLevel: client.permissionLevel
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                                >
                                  Open Client Workspace
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 2. Cross-Client Review & Reconciliation Queue */}
              {(activeNav === 'practice_overview' || activeNav === 'practice_queue') && (
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Cross-Client Review & Reconciliation Queue
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Operational tasks across authorized clients — click any item to jump straight into that client&apos;s ledger or bank feed
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-purple-800 bg-purple-50 px-2.5 py-1 rounded-full">
                      {practiceData.reviewQueue.length} Action Items
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {practiceData.reviewQueue.map((item) => {
                      const clientMeta = practiceData.clients.find((c) => c.tenantId === item.tenantId);
                      return (
                        <div
                          key={item.id}
                          className="p-4 px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs hover:bg-slate-50/70"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-purple-800">{item.id}</span>
                              <span className="font-semibold text-slate-900">{item.clientName}</span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                {item.category}
                              </span>
                              <StatusBadge status={item.priority} />
                            </div>
                            <p className="text-slate-600">{item.summary}</p>
                          </div>
                          <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0">
                            <div className="text-right">
                              <div className="font-medium text-slate-800">{item.assignee}</div>
                              <div className="text-[11px] text-slate-400">Due: {item.dueDate}</div>
                            </div>
                            <button
                              onClick={() =>
                                handleSelectWorkspace(
                                  item.tenantId,
                                  {
                                    firmName: practiceData.name,
                                    accountantName: item.assignee,
                                    permissions: clientMeta?.permissions || ['View Financial Reports'],
                                    permissionLevel: clientMeta?.permissionLevel || 'Audit Access'
                                  },
                                  item.targetNav
                                )
                              }
                              className="px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              Inspect in Client
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. Pending Client Invitations & Firm Staff Assignments Grid */}
              {(activeNav === 'practice_overview' ||
                activeNav === 'practice_invitations' ||
                activeNav === 'practice_staff') && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Pending Invitations */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">Pending Client Invitations</h3>
                        <p className="text-xs text-slate-500">Companies requesting external accounting access</p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800">
                        {practiceData.pendingInvites.length} Pending
                      </span>
                    </div>

                    {practiceData.pendingInvites.length === 0 ? (
                      <div className="p-6 text-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
                        All client practice invitations have been processed and added to your Client Directory.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {practiceData.pendingInvites.map((inv) => (
                          <div key={inv.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-sm text-slate-900">{inv.companyName}</div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  {inv.businessType} • Invited by {inv.invitedBy}
                                </div>
                              </div>
                              <span className="text-[11px] text-slate-400">{inv.sentAt}</span>
                            </div>
                            <div className="mt-2.5 text-xs text-slate-700 bg-white px-3 py-2 rounded-lg border border-slate-200/80">
                              <span className="font-medium">Requested Scope:</span> {inv.requestedScope}
                            </div>
                            <div className="mt-3 flex items-center gap-2">
                              <button
                                onClick={() => handleAcceptInvite(inv)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                              >
                                Accept Engagement
                              </button>
                              <button
                                onClick={() => handleDeclineInvite(inv)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Firm Staff & Client Assignments */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs space-y-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">Practice Team & Client Assignments</h3>
                        <p className="text-xs text-slate-500">Assign partners & staff to specific client workspaces</p>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {practiceData.staff.map((member, idx) => {
                        const assignedCount = practiceData.clients.filter(
                          (c) => c.assignedStaff === member.name
                        ).length;
                        return (
                          <div key={idx} className="py-3 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-semibold text-slate-900">{member.name}</div>
                              <div className="text-slate-500 mt-0.5">{member.role}</div>
                            </div>
                            <div className="flex items-center gap-4 text-right tabular-nums">
                              <div>
                                <div className="font-semibold text-slate-800">{assignedCount} Clients</div>
                                <div className="text-slate-400">{member.openTasks} open tasks</div>
                              </div>
                              <span className="px-2.5 py-1 rounded-md bg-purple-50 text-purple-800 font-semibold">
                                {member.utilization}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Interactive Client-to-Partner Reassignment */}
                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Client Engagement Lead Assignment
                      </div>
                      {practiceData.clients.map((client) => (
                        <div
                          key={client.tenantId}
                          className="flex items-center justify-between gap-2 text-xs bg-slate-50 px-3 py-2 rounded-lg border border-slate-200/70"
                        >
                          <span className="font-medium text-slate-800 truncate">{client.name}</span>
                          <select
                            value={client.assignedStaff}
                            onChange={(e) => handleAssignClientStaff(client.tenantId, e.target.value)}
                            className="bg-white border border-slate-200 rounded px-2 py-1 text-xs text-slate-700 cursor-pointer"
                          >
                            {practiceData.staff.map((s) => (
                              <option key={s.name} value={s.name}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 4. Practice Governance & Settings */}
              {activeNav === 'practice_settings' && (
                <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-xs max-w-3xl space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Accounting Practice Governance & Security</h2>
                  <p className="text-xs text-slate-500">
                    Configure firm-wide audit trails, multi-tenant isolation policies, and client engagement defaults.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2">
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">Practice Legal Name</div>
                      <div className="font-semibold text-slate-900 mt-1">{practiceData.legalName}</div>
                    </div>
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">Chartered Practice License</div>
                      <div className="font-semibold text-slate-900 mt-1">{practiceData.registrationNo}</div>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950">
                    <strong>Tenant Boundary Policy:</strong> Staff members can only open client workspaces explicitly assigned to them and inherit the exact granular permissions approved by each client&apos;s company owner.
                  </div>
                </div>
              )}
            </>
          )}

          {/* ============================================================== */}
          {/* B. COMPANY WORKSPACE DASHBOARDS (REAL ESTATE / CONST / TRADE)  */}
          {/* ============================================================== */}
          {!isPracticeWorkspace && activeNav === 'dashboard' && (
            <>
              {/* Welcome & Company Identity Header */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">{currentTenant.name}</h1>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${currentTenant.badgeColor}`}>
                      {currentTenant.typeLabel}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                      {currentTenant.fiscalYear}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    {currentTenant.legalName} • Isolated entity workspace • {dateRange}
                  </p>
                </div>

                {/* Context Quick Navigation Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {currentTenant.type === 'real_estate' && !accountantSession && (
                    <button
                      onClick={() => setActiveNav('properties')}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-purple-400 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      Manage 142 Units →
                    </button>
                  )}
                  {currentTenant.type === 'construction' && !accountantSession && (
                    <button
                      onClick={() => setActiveNav('projects')}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-purple-400 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      Active Sites & BOQ →
                    </button>
                  )}
                  <button
                    onClick={() => setActiveNav('banking')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-500 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Reconcile Bank Feed ({currentTenant.bankFeed.filter((b) => !b.matched).length})
                  </button>
                </div>
              </div>

              {/* 4 KPI Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {currentTenant.kpis.map((kpi, idx) => (
                  <div key={idx} className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                      <span>{kpi.label}</span>
                      <span
                        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          kpi.positive ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {kpi.positive ? <ArrowUpRight className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {kpi.delta}
                      </span>
                    </div>
                    <div className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">{kpi.value}</div>
                    <div className="text-xs text-slate-500 mt-1">{kpi.subtext}</div>
                  </div>
                ))}
              </div>

              {/* Primary Financial Chart + Industry Operational Widget */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7">
                  <FinancialBarChart
                    title={currentTenant.chartTitle}
                    data={currentTenant.chartData}
                    revLabel={currentTenant.type === 'construction' ? 'BOQ Budget' : 'Revenue'}
                    expLabel={currentTenant.type === 'construction' ? 'Actual Cost' : 'Expenses'}
                  />
                </div>

                {/* Right Operational Card: Tailored strictly to Business Type */}
                <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
                  {currentTenant.type === 'real_estate' && (
                    <>
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="text-sm font-semibold text-slate-900">Portfolio Occupancy & Rent Roll</h3>
                          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                            96.8% Occupied
                          </span>
                        </div>
                        <div className="space-y-3.5 mt-4">
                          {currentTenant.properties.map((prop) => {
                            const pct = Math.round((prop.occupiedUnits / prop.totalUnits) * 100);
                            return (
                              <div key={prop.id}>
                                <div className="flex items-center justify-between text-xs mb-1">
                                  <span className="font-medium text-slate-800 truncate pr-2">{prop.name}</span>
                                  <span className="text-slate-600 tabular-nums shrink-0">
                                    {prop.occupiedUnits}/{prop.totalUnits} units ({pct}%)
                                  </span>
                                </div>
                                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    style={{ width: `${pct}%` }}
                                    className="h-full bg-purple-600 rounded-full"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-500">3 urgent maintenance tickets open</span>
                        {!accountantSession && (
                          <button
                            onClick={() => setActiveNav('maintenance')}
                            className="text-purple-700 font-semibold hover:underline cursor-pointer"
                          >
                            View Tickets →
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {currentTenant.type === 'construction' && (
                    <>
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="text-sm font-semibold text-slate-900">Active Site & Alignment Progress</h3>
                          <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded">
                            4 Contracts
                          </span>
                        </div>
                        <div className="space-y-3.5 mt-3">
                          {currentTenant.projects.map((prj) => (
                            <div key={prj.id}>
                              <div className="flex items-center justify-between text-xs mb-1">
                                <span className="font-medium text-slate-800 truncate pr-2">{prj.name}</span>
                                <span className="font-semibold text-slate-700 tabular-nums shrink-0">
                                  {prj.progress}%
                                </span>
                              </div>
                              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  style={{ width: `${prj.progress}%` }}
                                  className={`h-full rounded-full ${
                                    prj.status === 'Cost Watch' ? 'bg-amber-500' : 'bg-emerald-500'
                                  }`}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-amber-700 font-medium">2 site materials below reorder point</span>
                        {!accountantSession && (
                          <button
                            onClick={() => setActiveNav('materials_stores')}
                            className="text-purple-700 font-semibold hover:underline cursor-pointer"
                          >
                            Check Stores →
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {currentTenant.type === 'general' && (
                    <>
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="text-sm font-semibold text-slate-900">Stock Valuation & Reorder Watch</h3>
                          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                            $412.9k On Hand
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {currentTenant.products.map((prod) => (
                            <div key={prod.sku} className="py-2.5 flex items-center justify-between text-xs">
                              <div className="min-w-0 pr-2">
                                <div className="font-medium text-slate-800 truncate">{prod.name}</div>
                                <div className="text-[11px] text-slate-400">{prod.sku} • {prod.stock} units</div>
                              </div>
                              <StatusBadge status={prod.status} />
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-500">2 warehouses synced</span>
                        {!accountantSession && (
                          <button
                            onClick={() => setActiveNav('inventory_trade')}
                            className="text-purple-700 font-semibold hover:underline cursor-pointer"
                          >
                            Open Inventory →
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Recent Invoices, Bills & Valuations Table */}
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {currentTenant.type === 'real_estate'
                        ? 'Recent Rent Invoices & Vendor Bills'
                        : currentTenant.type === 'construction'
                        ? 'Certified IPC Valuations & Supplier Bills'
                        : 'Recent Sales Invoices & Purchase Bills'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Live accounts receivable & payable activity</p>
                  </div>
                  <button
                    onClick={() => setActiveNav('invoices_bills')}
                    className="text-xs font-semibold text-purple-700 hover:underline cursor-pointer"
                  >
                    View Full Ledger →
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-5">Reference</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Counterparty</th>
                        <th className="py-3 px-4">Due Date</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {currentTenant.invoices.slice(0, 5).map((doc) => (
                        <tr key={doc.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-5 font-semibold text-purple-800">{doc.id}</td>
                          <td className="py-3.5 px-4 text-slate-600">{doc.type}</td>
                          <td className="py-3.5 px-4 font-medium text-slate-900">{doc.party}</td>
                          <td className="py-3.5 px-4 text-slate-500 tabular-nums">{doc.dueDate}</td>
                          <td className="py-3.5 px-4 text-right font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(doc.amount)}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <StatusBadge status={doc.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ============================================================== */}
          {/* C. REAL-ESTATE SPECIFIC SUB-SCREENS (PROPERTIES & UNITS)       */}
          {/* ============================================================== */}
          {!isPracticeWorkspace &&
            currentTenant.type === 'real_estate' &&
            ['properties', 'tenancies', 'rent_mgmt', 'maintenance'].includes(activeNav) && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h1 className="text-xl font-semibold text-slate-900">
                      {activeNav === 'properties'
                        ? 'Properties, Buildings & Units'
                        : activeNav === 'tenancies'
                        ? 'Tenants & Active Tenancies'
                        : activeNav === 'rent_mgmt'
                        ? 'Rent Roll & Arrears Management'
                        : 'Facility Maintenance & Work Orders'}
                    </h1>
                    <p className="text-xs text-slate-500 mt-1">
                      {currentTenant.name} • 4 Managed Properties • 142 Total Leasable Units
                    </p>
                  </div>
                  <button
                    onClick={() => setQuickModalOpen(true)}
                    className="px-3.5 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-medium inline-flex items-center gap-1.5 self-start cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Record Rent Charge
                  </button>
                </div>

                {/* Building Portfolio Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {currentTenant.properties.map((prop) => (
                    <div
                      key={prop.id}
                      onClick={() =>
                        setSelectedPropertyFilter(
                          selectedPropertyFilter === prop.name ? 'All' : prop.name
                        )
                      }
                      className={`bg-white rounded-xl border p-4 shadow-xs cursor-pointer transition-all ${
                        selectedPropertyFilter === prop.name
                          ? 'border-purple-600 ring-2 ring-purple-600/15'
                          : 'border-slate-200 hover:border-purple-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded">
                          {prop.id}
                        </span>
                        <span className="text-xs font-semibold text-emerald-700">
                          {prop.occupiedUnits}/{prop.totalUnits} Units
                        </span>
                      </div>
                      <h3 className="font-semibold text-sm text-slate-900 mt-2.5">{prop.name}</h3>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" />
                        {prop.location}
                      </p>
                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-500">Monthly Roll</span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(prop.monthlyRoll)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Units & Tenancy Ledger Table */}
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Unit Occupancy, Leases & Rent Status
                        {selectedPropertyFilter !== 'All' && ` — ${selectedPropertyFilter}`}
                      </h3>
                      <p className="text-xs text-slate-500">Click any property card above to filter units</p>
                    </div>
                    {selectedPropertyFilter !== 'All' && (
                      <button
                        onClick={() => setSelectedPropertyFilter('All')}
                        className="text-xs text-purple-700 font-medium hover:underline cursor-pointer"
                      >
                        Clear Property Filter
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 px-5">Unit</th>
                          <th className="py-3 px-4">Building</th>
                          <th className="py-3 px-4">Tenant</th>
                          <th className="py-3 px-4">Lease Expiry</th>
                          <th className="py-3 px-4 text-right">Monthly Rent</th>
                          <th className="py-3 px-4 text-right">Arrears</th>
                          <th className="py-3 px-5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {currentTenant.units
                          .filter(
                            (u) => selectedPropertyFilter === 'All' || u.property === selectedPropertyFilter
                          )
                          .map((u) => (
                            <tr key={u.unit} className="hover:bg-slate-50/70">
                              <td className="py-3.5 px-5 font-semibold text-purple-800">{u.unit}</td>
                              <td className="py-3.5 px-4 text-slate-700">{u.property}</td>
                              <td className="py-3.5 px-4 font-medium text-slate-900">{u.tenant}</td>
                              <td className="py-3.5 px-4 text-slate-500 tabular-nums">{u.leaseEnd}</td>
                              <td className="py-3.5 px-4 text-right font-medium tabular-nums">
                                {formatCurrency(u.rent)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-semibold tabular-nums text-rose-600">
                                {u.balance > 0 ? formatCurrency(u.balance) : '—'}
                              </td>
                              <td className="py-3.5 px-5 text-right">
                                <StatusBadge status={u.status} />
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Maintenance Work Orders */}
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-slate-100">
                    <h3 className="text-sm font-semibold text-slate-900">Active Facility Maintenance Work Orders</h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {currentTenant.maintenance.map((m) => (
                      <div key={m.id} className="p-4 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-purple-800">{m.id}</span>
                            <span className="font-semibold text-slate-900">{m.issue}</span>
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {m.unit} • Assigned Contractor: {m.vendor}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-slate-800 tabular-nums">{formatCurrency(m.cost)}</span>
                          <StatusBadge status={m.priority} />
                          <StatusBadge status={m.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

          {/* ============================================================== */}
          {/* D. CONSTRUCTION & CIVIL ENGINEERING SUB-SCREENS                */}
          {/* ============================================================== */}
          {!isPracticeWorkspace &&
            currentTenant.type === 'construction' &&
            ['projects', 'boq_wbs', 'materials_stores', 'subcontractors'].includes(activeNav) && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h1 className="text-xl font-semibold text-slate-900">
                      {activeNav === 'projects'
                        ? 'Construction Projects & Road Alignments'
                        : activeNav === 'boq_wbs'
                        ? 'Work Breakdown Structure (WBS) & BOQ Cost Control'
                        : activeNav === 'materials_stores'
                        ? 'Site Materials, Batching Plant & Stores'
                        : 'Subcontractor Valuations & Retentions'}
                    </h1>
                    <p className="text-xs text-slate-500 mt-1">
                      {currentTenant.name} • Active Contract Portfolio: $24.85M
                    </p>
                  </div>
                  <button
                    onClick={() => setQuickModalOpen(true)}
                    className="px-3.5 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-medium inline-flex items-center gap-1.5 self-start cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Raise Interim Valuation (IPC)
                  </button>
                </div>

                {/* Active Projects Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {currentTenant.projects.map((prj) => (
                    <div key={prj.id} className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-purple-800 bg-purple-50 px-2.5 py-0.5 rounded">
                          {prj.id}
                        </span>
                        <StatusBadge status={prj.status} />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 mt-2.5">{prj.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">Client: {prj.client}</p>
                      <div className="mt-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200/70 text-xs text-slate-700">
                        <span className="font-semibold text-slate-900">Engineering Status:</span> {prj.alignmentStatus}
                      </div>
                      <div className="mt-4 grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div>
                          <div className="text-slate-400">Contract Sum</div>
                          <div className="font-semibold text-slate-900">{formatCurrency(prj.contractSum)}</div>
                        </div>
                        <div>
                          <div className="text-slate-400">Actual Cost</div>
                          <div className="font-semibold text-slate-900">{formatCurrency(prj.actualCost)}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-slate-400">Completion</div>
                          <div className="font-semibold text-emerald-700">{prj.progress}%</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* WBS & BOQ Cost Table */}
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-slate-100">
                    <h3 className="text-sm font-semibold text-slate-900">
                      WBS & BOQ Budget vs. Actual Cost (Coastal Expressway Lot 2)
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 px-5">WBS Code</th>
                          <th className="py-3 px-4">Work Package Description</th>
                          <th className="py-3 px-4 text-right">BOQ Budget</th>
                          <th className="py-3 px-4 text-right">Actual Cost</th>
                          <th className="py-3 px-4 text-right">Variance</th>
                          <th className="py-3 px-5 text-right">Progress</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {currentTenant.wbsItems.map((w) => {
                          const variance = w.boqBudget - w.actualCost;
                          return (
                            <tr key={w.code} className="hover:bg-slate-50/70">
                              <td className="py-3.5 px-5 font-semibold text-purple-800">{w.code}</td>
                              <td className="py-3.5 px-4 font-medium text-slate-900">{w.package}</td>
                              <td className="py-3.5 px-4 text-right tabular-nums">{formatCurrency(w.boqBudget)}</td>
                              <td className="py-3.5 px-4 text-right tabular-nums">{formatCurrency(w.actualCost)}</td>
                              <td className="py-3.5 px-4 text-right font-semibold text-emerald-700 tabular-nums">
                                +{formatCurrency(variance)}
                              </td>
                              <td className="py-3.5 px-5 text-right font-semibold tabular-nums">{w.completion}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Site Stores & Subcontractors Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">Site Materials & Store Balances</h3>
                    <div className="divide-y divide-slate-100">
                      {currentTenant.materials.map((mat) => (
                        <div key={mat.sku} className="py-3 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-semibold text-slate-900">{mat.name}</div>
                            <div className="text-slate-500 mt-0.5">
                              {mat.store} • Stock: <strong className="text-slate-800">{mat.stock}</strong> (Reorder: {mat.reorder})
                            </div>
                          </div>
                          <StatusBadge status={mat.status} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">Subcontractor Certificates & Retentions</h3>
                    <div className="divide-y divide-slate-100">
                      {currentTenant.subcontractors.map((sub) => (
                        <div key={sub.id} className="py-3 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-semibold text-slate-900">{sub.name}</div>
                            <div className="text-slate-500 mt-0.5">{sub.scope}</div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="font-semibold text-slate-900">Due: {formatCurrency(sub.payable)}</div>
                            <div className="text-slate-400">10% Retention: {formatCurrency(sub.retention)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

          {/* ============================================================== */}
          {/* E. GENERAL TRADING INVENTORY CATALOG                           */}
          {/* ============================================================== */}
          {!isPracticeWorkspace &&
            currentTenant.type === 'general' &&
            activeNav === 'inventory_trade' && (
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h1 className="text-lg font-semibold text-slate-900">Wholesale Inventory & Stock Catalog</h1>
                    <p className="text-xs text-slate-500 mt-0.5">Real-time SKU valuation across Main & Port Warehouses</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-5">SKU</th>
                        <th className="py-3 px-4">Product Name</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4 text-right">On Hand</th>
                        <th className="py-3 px-4 text-right">Unit Cost</th>
                        <th className="py-3 px-4 text-right">Wholesale Price</th>
                        <th className="py-3 px-5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {currentTenant.products.map((p) => (
                        <tr key={p.sku} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-5 font-semibold text-purple-800">{p.sku}</td>
                          <td className="py-3.5 px-4 font-medium text-slate-900">{p.name}</td>
                          <td className="py-3.5 px-4 text-slate-600">{p.category}</td>
                          <td className="py-3.5 px-4 text-right font-semibold tabular-nums">{p.stock} units</td>
                          <td className="py-3.5 px-4 text-right tabular-nums">{formatCurrency(p.costPrice)}</td>
                          <td className="py-3.5 px-4 text-right font-semibold tabular-nums">{formatCurrency(p.unitPrice)}</td>
                          <td className="py-3.5 px-5 text-right">
                            <StatusBadge status={p.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          {/* ============================================================== */}
          {/* F. SALES INVOICES & PURCHASE BILLS (ALL COMPANY TENANTS)       */}
          {/* ============================================================== */}
          {!isPracticeWorkspace && activeNav === 'invoices_bills' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-semibold text-slate-900">Sales Invoices & Purchase Bills</h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Isolated receivables & payables ledger for {currentTenant.name}
                  </p>
                </div>
                <button
                  onClick={() => setQuickModalOpen(true)}
                  className="px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-medium inline-flex items-center gap-1.5 self-start cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create Invoice / Bill
                </button>
              </div>

              <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                {/* Filter & Search Bar */}
                <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    {['All', 'Invoices', 'Bills', 'Overdue'].map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setLedgerFilter(tab)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                          ledgerFilter === tab
                            ? 'bg-purple-700 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      placeholder="Filter by reference or party..."
                      className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-5">Document #</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Customer / Vendor</th>
                        <th className="py-3 px-4">Issue Date</th>
                        <th className="py-3 px-4">Due Date</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredLedger.map((doc) => (
                        <tr key={doc.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-5 font-semibold text-purple-800">{doc.id}</td>
                          <td className="py-3.5 px-4 text-slate-600">{doc.type}</td>
                          <td className="py-3.5 px-4 font-medium text-slate-900">{doc.party}</td>
                          <td className="py-3.5 px-4 text-slate-500 tabular-nums">{doc.date}</td>
                          <td className="py-3.5 px-4 text-slate-500 tabular-nums">{doc.dueDate}</td>
                          <td className="py-3.5 px-4 text-right font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(doc.amount)}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <StatusBadge status={doc.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* G. BANKING & INTERACTIVE FEED RECONCILIATION                   */}
          {/* ============================================================== */}
          {!isPracticeWorkspace && activeNav === 'banking' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold text-slate-900">Banking & Statement Reconciliation</h1>
                <p className="text-xs text-slate-500 mt-1">
                  Connected corporate bank feeds & escrow accounts for {currentTenant.name}
                </p>
              </div>

              {/* Bank Account Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {currentTenant.bankAccounts.map((acc) => (
                  <div key={acc.id} className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500">{acc.number}</span>
                      {acc.unmatched > 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          {acc.unmatched} Unreconciled
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Reconciled
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-2">{acc.name}</div>
                    <div className="text-2xl font-semibold text-slate-900 mt-3 tabular-nums">
                      {formatCurrency(acc.balance)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Interactive Reconciliation Matching Workspace */}
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Live Bank Feed vs. Leznard Ledger Matching</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Click &ldquo;Match & Reconcile&rdquo; to post cleared bank lines directly to the general ledger
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {currentTenant.bankFeed.map((line) => (
                    <div
                      key={line.id}
                      className="p-4 px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2.5">
                          <span className="text-slate-400 tabular-nums">{line.date}</span>
                          <span className="font-semibold text-slate-900">{line.desc}</span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2 text-slate-600">
                          <ArrowLeftRight className="w-3.5 h-3.5 text-purple-600" />
                          <span>Suggested Ledger Entry:</span>
                          <span className="font-medium text-purple-800 bg-purple-50 px-2 py-0.5 rounded">
                            {line.ledgerMatch}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between lg:justify-end gap-4">
                        <span
                          className={`text-sm font-semibold tabular-nums ${
                            line.amount >= 0 ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {line.amount >= 0 ? `+${formatCurrency(line.amount)}` : formatCurrency(line.amount)}
                        </span>

                        <button
                          onClick={() => handleToggleReconcile(line.id)}
                          className={`px-3.5 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            line.matched
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-purple-700 hover:bg-purple-800 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {line.matched ? 'Reconciled' : 'Match & Reconcile'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* H. ACCOUNTING & FINANCIAL STATEMENTS (P&L / BALANCE SHEET)     */}
          {/* ============================================================== */}
          {!isPracticeWorkspace && activeNav === 'accounting' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-semibold text-slate-900">Accounting & Financial Statements</h1>
                  <p className="text-xs text-slate-500 mt-1">
                    {currentTenant.legalName} • Industry-Specific Chart of Accounts
                  </p>
                </div>
                <div className="flex items-center gap-2 bg-white p-1 rounded-lg border border-slate-200 self-start">
                  <button
                    onClick={() => setReportTab('pnl')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      reportTab === 'pnl' ? 'bg-purple-700 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Profit & Loss
                  </button>
                  <button
                    onClick={() => setReportTab('bs')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      reportTab === 'bs' ? 'bg-purple-700 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Balance Sheet
                  </button>
                </div>
              </div>

              {reportTab === 'pnl' ? (
                <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-xs max-w-4xl">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">Statement of Profit or Loss</h2>
                      <p className="text-xs text-slate-500">{currentTenant.name} • {dateRange}</p>
                    </div>
                    <button
                      onClick={() => triggerToast('Exported Profit & Loss PDF statement')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export PDF
                    </button>
                  </div>

                  <div className="mt-5 space-y-6 text-xs">
                    {currentTenant.financials.pnl.map((group) => {
                      const groupTotal = group.items.reduce((sum, i) => sum + i.amount, 0);
                      return (
                        <div key={group.category}>
                          <div className="font-semibold uppercase tracking-wider text-slate-500 mb-2">
                            {group.category}
                          </div>
                          <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                            {group.items.map((line) => (
                              <div key={line.code} className="py-2.5 flex items-center justify-between">
                                <div>
                                  <span className="font-mono text-slate-400 mr-3">{line.code}</span>
                                  <span className="font-medium text-slate-800">{line.name}</span>
                                </div>
                                <span className="font-semibold text-slate-900 tabular-nums">
                                  {formatCurrency(line.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                          <div className="py-2.5 flex items-center justify-between font-semibold text-slate-900">
                            <span>Total {group.category}</span>
                            <span className="tabular-nums">{formatCurrency(groupTotal)}</span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Net Operating Income */}
                    {(() => {
                      const totalRev = currentTenant.financials.pnl[0].items.reduce((s, i) => s + i.amount, 0);
                      const totalExp = currentTenant.financials.pnl[1].items.reduce((s, i) => s + i.amount, 0);
                      const netIncome = totalRev - totalExp;
                      return (
                        <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
                          <span className="text-sm font-semibold text-emerald-950">Net Operating Surplus</span>
                          <span className="text-base font-bold text-emerald-700 tabular-nums">
                            {formatCurrency(netIncome)}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-xs max-w-4xl space-y-6 text-xs">
                  <div className="pb-4 border-b border-slate-200">
                    <h2 className="text-base font-semibold text-slate-900">Statement of Financial Position (Balance Sheet)</h2>
                    <p className="text-xs text-slate-500">{currentTenant.name} • As of Dec 31, 2026</p>
                  </div>

                  <div>
                    <div className="font-semibold uppercase tracking-wider text-slate-500 mb-2">Assets</div>
                    <div className="divide-y divide-slate-100 border-y border-slate-100">
                      {currentTenant.financials.balanceSheet.assets.map((a, i) => (
                        <div key={i} className="py-2.5 flex justify-between">
                          <span className="font-medium text-slate-800">{a.name}</span>
                          <span className="font-semibold tabular-nums">{formatCurrency(a.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="font-semibold uppercase tracking-wider text-slate-500 mb-2">Liabilities</div>
                    <div className="divide-y divide-slate-100 border-y border-slate-100">
                      {currentTenant.financials.balanceSheet.liabilities.map((l, i) => (
                        <div key={i} className="py-2.5 flex justify-between">
                          <span className="font-medium text-slate-800">{l.name}</span>
                          <span className="font-semibold tabular-nums">{formatCurrency(l.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between">
                    <span className="text-sm font-semibold text-purple-950">Total Shareholders&apos; Equity</span>
                    <span className="text-base font-bold text-purple-800 tabular-nums">
                      {formatCurrency(currentTenant.financials.balanceSheet.equity)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* I. COMPANY SETTINGS, MODULES & EXTERNAL ACCOUNTANT ACCESS      */}
          {/* ============================================================== */}
          {!isPracticeWorkspace && activeNav === 'settings' && (
            <div className="space-y-6 max-w-4xl">
              <div>
                <h1 className="text-xl font-semibold text-slate-900">Workspace Settings & Access Control</h1>
                <p className="text-xs text-slate-500 mt-1">
                  Configure enabled business modules and external accounting firm permissions for {currentTenant.name}
                </p>
              </div>

              {/* External Accountant Firm Permissions Manager */}
              <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">External Accounting Firm Access</h2>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {currentTenant.accountantAccess.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Authorized Practice: <strong>{currentTenant.accountantAccess.firmName}</strong> (Lead: {currentTenant.accountantAccess.leadPartner})
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="text-xs font-semibold text-slate-700">
                    Granular Permissions Granted to {currentTenant.accountantAccess.firmName}:
                  </div>
                  {[
                    'View Financial Reports',
                    'Reconcile Bank Feeds',
                    'Review & Post Journals',
                    'Audit Project WIP & Journals',
                    'Approve Vendor Bills'
                  ].map((perm) => {
                    const checked = currentTenant.accountantAccess.grantedPermissions.includes(perm);
                    return (
                      <label
                        key={perm}
                        className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs"
                      >
                        <span className="font-medium text-slate-800">{perm}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleAccountantPerm(perm)}
                          className="w-4 h-4 accent-purple-700 rounded cursor-pointer"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Active Industry Modules */}
              <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-xs">
                <h2 className="text-base font-semibold text-slate-900">Enabled Workspace Modules</h2>
                <p className="text-xs text-slate-500 mt-0.5 mb-4">
                  Only modules relevant to <strong>{currentTenant.typeLabel}</strong> are active in this tenant&apos;s navigation.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {currentTenant.enabledModules.map((modKey) => {
                    const mod = MODULE_DEFINITIONS[modKey];
                    if (!mod) return null;
                    return (
                      <div
                        key={modKey}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
                      >
                        <span className="font-medium text-slate-800">{mod.label}</span>
                        <span className="text-emerald-700 font-semibold">Enabled</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ==================================================================== */}
      {/* QUICK ACTION CREATE INVOICE / BILL MODAL                             */}
      {/* ==================================================================== */}
      {quickModalOpen && !isPracticeWorkspace && (
        <div className="fixed inset-0 bg-slate-950/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Post Entry to {currentTenant.name}
                </h3>
                <p className="text-xs text-slate-500">Isolated tenant general ledger entry</p>
              </div>
              <button
                onClick={() => setQuickModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDocument} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Entry Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {['Invoice', 'Bill'].map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => setNewDocType(t)}
                      className={`py-2 rounded-lg font-medium border cursor-pointer ${
                        newDocType === t
                          ? 'bg-purple-700 text-white border-purple-700'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {t === 'Invoice' ? 'Sales / Rent / IPC Invoice' : 'Supplier / Vendor Bill'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {newDocType === 'Invoice' ? 'Client / Tenant Name' : 'Vendor / Subcontractor Name'}
                </label>
                <input
                  type="text"
                  required
                  value={newDocParty}
                  onChange={(e) => setNewDocParty(e.target.value)}
                  placeholder={
                    currentTenant.type === 'real_estate'
                      ? 'e.g., Unit MR-204 • Tola Martins'
                      : currentTenant.type === 'construction'
                      ? 'e.g., Coastal Lot 2 • IPC #09'
                      : 'e.g., Prime Retail Distributors'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (USD)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={newDocAmount}
                    onChange={(e) => setNewDocAmount(e.target.value)}
                    placeholder="4500.00"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={newDocDueDate}
                    onChange={(e) => setNewDocDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-medium cursor-pointer"
                >
                  Post to Ledger
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* GLOBAL COMMAND SEARCH MODAL (⌘K)                                     */}
      {/* ==================================================================== */}
      {searchModalOpen && (
        <div className="fixed inset-0 bg-slate-950/50 z-50 flex items-start justify-center pt-20 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-100 flex items-center gap-2.5">
              <Search className="w-4 h-4 text-purple-600" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to workspace, module, or switch company..."
                className="flex-1 text-sm focus:outline-none"
              />
              <button
                onClick={() => setSearchModalOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-700 px-2 py-1 rounded border border-slate-200 cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="p-3 max-h-80 overflow-y-auto space-y-3 text-xs">
              <div>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Switch Isolated Organization
                </div>
                {Object.values(tenants)
                  .filter((t) => t.name.toLowerCase().includes(searchQuery.toLowerCase()))
                  .map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        handleSelectWorkspace(t.id, null);
                        setSearchModalOpen(false);
                        setSearchQuery('');
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-purple-50 flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="font-medium text-slate-900">{t.name}</span>
                      <span className="text-slate-500">{t.typeLabel}</span>
                    </button>
                  ))}
                <button
                  onClick={() => {
                    handleSelectWorkspace('sterling-vance-practice', null);
                    setSearchModalOpen(false);
                    setSearchQuery('');
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-emerald-50 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="font-medium text-emerald-900">Sterling & Vance LLP</span>
                  <span className="text-emerald-700 font-medium">Accounting Firm Practice</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Action Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#19112B] text-white px-4 py-2.5 rounded-xl shadow-lg border border-purple-700/60 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}