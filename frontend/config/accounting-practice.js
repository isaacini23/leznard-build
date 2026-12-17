// Permission catalogue and initial selection used by the accounting-practice invitation form.
export const PERMISSION_GROUPS = [
  { label: 'Accounting & reporting', items: [
    ['accounting.account.view', 'View chart of accounts'],
    ['accounting.account.manage', 'Manage chart of accounts'],
    ['accounting.journal.view', 'View journals'],
    ['accounting.journal.manage', 'Manage journals'],
    ['accounting.journal.post', 'Post journal entries'],
    ['accounting.ledger.view', 'View general ledger'],
    ['accounting.period.close', 'Close accounting periods'],
    ['reports.report.view', 'View financial reports'],
  ]},
  { label: 'Sales, purchases & payments', items: [
    ['sales.invoice.view', 'View sales invoices'],
    ['sales.invoice.manage', 'Manage sales invoices'],
    ['sales.invoice.post', 'Post sales invoices'],
    ['purchases.bill.view', 'View purchase bills'],
    ['purchases.bill.manage', 'Manage purchase bills'],
    ['purchases.bill.post', 'Post purchase bills'],
    ['payments.payment.view', 'View payments'],
    ['payments.payment.manage', 'Manage payments'],
    ['payments.payment.post', 'Post payments'],
  ]},
  { label: 'Banking', items: [
    ['banking.account.view', 'View bank accounts'],
    ['banking.account.manage', 'Manage bank accounts'],
    ['banking.transfer.manage', 'Manage transfers'],
    ['banking.statement.import', 'Import bank statements'],
    ['banking.reconciliation.view', 'View reconciliations'],
    ['banking.reconciliation.manage', 'Manage reconciliations'],
  ]},
  { label: 'Property & construction', items: [
    ['properties.property.view', 'View properties'],
    ['properties.lease.view', 'View leases and tenancies'],
    ['properties.document.view', 'View property documents'],
    ['properties.profitability.view', 'View property profitability'],
    ['properties.maintenance.view', 'View maintenance records'],
    ['construction.project.view', 'View construction projects'],
    ['construction.project.manage', 'Manage construction projects'],
    ['construction.site.view', 'View site records'],
    ['construction.diary.view', 'View site diaries'],
  ]},
  { label: 'Contacts & inventory', items: [
    ['contacts.contact.view', 'View contacts'],
    ['contacts.contact.manage', 'Manage contacts'],
    ['inventory.item.view', 'View inventory items'],
    ['inventory.stock.view', 'View stock levels'],
  ]},
];

export const DEFAULT_PERMISSIONS = [
  'accounting.account.view', 'accounting.journal.view', 'accounting.ledger.view',
  'reports.report.view', 'contacts.contact.view', 'sales.invoice.view',
  'purchases.bill.view', 'payments.payment.view', 'banking.account.view'
];
