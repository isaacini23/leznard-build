// Presentation and API metric configuration by business type.
// These maps control UI composition; they do not replace backend authorization.

export const BUSINESS_TYPE_LABELS = { real_estate: 'Real Estate & Property Management', construction: 'Construction & Civil Engineering', general_business: 'General Business & Trading', logistics: 'Logistics & Transportation', accounting_firm: 'Accounting Firm', other: 'Other Business' };
export const BUSINESS_MODULES = {
      real_estate: ['dashboard','contacts','properties','tenancies','rent_mgmt','maintenance','invoices_bills','banking','accounting','settings'],
      construction: ['dashboard','contacts','projects','boq_wbs','materials_stores','subcontractors','invoices_bills','banking','accounting','settings'],
      general_business: ['dashboard','contacts','inventory_trade','invoices_bills','banking','accounting','settings'],
      logistics: ['dashboard','contacts','inventory_trade','invoices_bills','banking','accounting','settings'],
      accounting_firm: ['dashboard','contacts','invoices_bills','banking','accounting','settings'],
      other: ['dashboard','contacts','invoices_bills','banking','accounting','settings']
    };
export const MODULE_PERMISSIONS = {
      contacts: ['contacts.contact.view', 'contacts.contact.manage'],
      properties: ['properties.property.view'],
      tenancies: ['properties.lease.view'],
      rent_mgmt: ['properties.lease.view'],
      maintenance: ['properties.maintenance.view'],
      invoices_bills: ['sales.invoice.view', 'purchases.bill.view'],
      banking: ['banking.account.view', 'banking.reconciliation.view'],
      accounting: ['accounting.account.view', 'accounting.journal.view', 'accounting.ledger.view', 'reports.report.view'],
      projects: ['construction.project.view'],
      boq_wbs: ['construction.project.view', 'construction.engineering.structure.view'],
      materials_stores: ['inventory.item.view', 'inventory.store.view', 'inventory.stock.view'],
      subcontractors: ['construction.project.view'],
      inventory_trade: ['inventory.item.view', 'inventory.stock.view'],
      settings: ['access.role.manage']
    };

export const WORKSPACE_METRIC_DEFINITIONS = {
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
