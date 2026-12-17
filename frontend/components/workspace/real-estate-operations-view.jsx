'use client';

import { MapPin, Plus } from 'lucide-react';
import { StatusBadge, formatCurrency } from '../shared/financial-visuals';

export default function RealEstateOperationsView({ isPracticeWorkspace, currentTenant, activeNav, setQuickModalOpen, selectedPropertyFilter, setSelectedPropertyFilter }) {
  return (
    <>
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


    </>
  );
}
