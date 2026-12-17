'use client';

import { StatusBadge, formatCurrency } from '../shared/financial-visuals';

export default function InventoryOperationsView({ isPracticeWorkspace, currentTenant, activeNav }) {
  return (
    <>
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


    </>
  );
}
