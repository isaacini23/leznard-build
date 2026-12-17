'use client';

import { Plus } from 'lucide-react';
import { StatusBadge, formatCurrency } from '../shared/financial-visuals';

export default function ConstructionOperationsView({ isPracticeWorkspace, currentTenant, activeNav, setQuickModalOpen }) {
  return (
    <>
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


    </>
  );
}
