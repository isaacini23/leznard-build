// Prototype workspace fixtures for local UI demonstration only.
// Live organization data must continue to come from the authenticated API.

export const INITIAL_TENANTS = {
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

// Dedicated Accounting Firm Practice Workspace (isolated demo workspace).
// Dedicated Accounting Firm Practice Workspace (Completely isolated from client ledgers)
export const ACCOUNTING_FIRM_PRACTICE = {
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
