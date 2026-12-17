'use client';

import { ArrowUpRight, Clock } from 'lucide-react';
import { FinancialBarChart, StatusBadge, formatCurrency } from '../shared/financial-visuals';

export default function CompanyDashboardOverview({
  isPracticeWorkspace, activeNav, currentTenant, accountantSession,
  setActiveNav, dateRange
}) {
  return (
    <>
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


    </>
  );
}
