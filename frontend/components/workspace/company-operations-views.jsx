'use client';

import { Plus, Search, ArrowLeftRight, CheckCircle2, Download } from 'lucide-react';
import { StatusBadge, formatCurrency } from '../shared/financial-visuals';

export default function CompanyOperationsViews({
  isPracticeWorkspace, activeNav, currentTenant, setQuickModalOpen,
  ledgerFilter, setLedgerFilter, ledgerSearch, setLedgerSearch, filteredLedger,
  handleToggleReconcile, reportTab, setReportTab, triggerToast,
  handleToggleAccountantPerm, MODULE_DEFINITIONS
}) {
  return (
    <>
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

    </>
  );
}
