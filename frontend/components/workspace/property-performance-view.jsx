'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { rowsFrom } from '../../utils/workspace-module';
import { BarChart3, RefreshCw } from 'lucide-react';

const today = new Date().toISOString().slice(0, 10);
const monthStart = today.slice(0, 8) + '01';
const input = 'rounded-lg border border-slate-300 px-3 py-2 text-xs';
const money = (value, currency) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN', maximumFractionDigits: 2 }).format(Number(value || 0));

export default function PropertyPerformanceView({ organizationId, permissions = [] }) {
  const canView = permissions.includes('*') || permissions.includes('properties.profitability.view');
  const [properties, setProperties] = useState([]);
  const [propertyId, setPropertyId] = useState('');
  const [start, setStart] = useState(monthStart);
  const [end, setEnd] = useState(today);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!organizationId || !canView) return;
    let active = true;
    apiRequest('/properties/', { organizationId })
      .then(data => {
        if (!active) return;
        const items = rowsFrom(data);
        setProperties(items);
        if (!propertyId && items[0]?.id) setPropertyId(items[0].id);
      })
      .catch(err => { if (active) setError(err.message || 'Unable to load properties.'); });
    return () => { active = false; };
  }, [organizationId, canView, propertyId]);

  useEffect(() => {
    if (!organizationId || !canView || !propertyId || !start || !end) return;
    let active = true;
    setLoading(true); setError('');
    apiRequest(`/properties/${propertyId}/profitability/?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, { organizationId })
      .then(data => { if (active) setReport(data); })
      .catch(err => { if (active) { setReport(null); setError(err.message || 'Unable to load property performance.'); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [organizationId, canView, propertyId, start, end]);

  if (!canView) return <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-sm font-semibold">Property performance</h2><p className="mt-2 text-xs text-slate-500">Your role does not include property profitability reporting.</p></section>;

  const metrics = [
    ['Rent billed', 'rent_billed'],
    ['Rent collected', 'rent_collected'],
    ['Outstanding rent', 'outstanding_rent_as_of_end_date'],
    ['Operating expenses', 'operating_expenses'],
    ['Expenses paid', 'operating_expenses_paid'],
    ['Net operating income', 'net_operating_income'],
    ['Cash net operating income', 'cash_net_operating_income'],
  ];

  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
      <div><div className="flex items-center gap-2"><BarChart3 size={16} className="text-purple-700"/><h2 className="text-sm font-semibold">Property performance</h2></div><p className="mt-1 text-xs text-slate-500">Accrual and cash performance calculated from posted rent invoices, receipts and property-linked purchase bills.</p></div>
      <button type="button" onClick={() => { if (propertyId) { setStart(monthStart); setEnd(today); } }} className="rounded-lg border px-3 py-2 text-xs"><RefreshCw size={13} className="mr-1 inline"/> This month</button>
    </div>
    <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
      <label className="grid gap-1 text-xs font-medium text-slate-600">Property<select className={input} value={propertyId} onChange={e=>setPropertyId(e.target.value)}><option value="">Choose property</option>{properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-medium text-slate-600">From<input className={input} type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label className="grid gap-1 text-xs font-medium text-slate-600">To<input className={input} type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label>
    </div>
    {error && <div role="alert" className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
    {loading ? <p className="p-8 text-center text-xs text-slate-500">Calculating property performance…</p> : report ? <div className="p-4">
      <div className="mb-3 flex flex-wrap justify-between gap-2 text-xs text-slate-500"><span>{report.property_name}</span><span>{report.start_date} to {report.end_date} · {report.currency}</span></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{metrics.map(([title,key])=><div key={key} className="rounded-lg bg-slate-50 p-3"><p className="text-[11px] text-slate-500">{title}</p><p className="mt-1 text-base font-semibold tabular-nums text-slate-900">{money(report[key], report.currency)}</p></div>)}</div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><div className="rounded-lg border border-slate-100 p-3"><p className="text-xs text-slate-500">Rent invoices in period</p><p className="mt-1 text-lg font-semibold">{report.rent_invoice_count}</p></div><div className="rounded-lg border border-slate-100 p-3"><p className="text-xs text-slate-500">Expense bills in period</p><p className="mt-1 text-lg font-semibold">{report.expense_bill_count}</p></div></div>
    </div> : <p className="p-8 text-center text-xs text-slate-500">Select a property and reporting period to view its performance.</p>}
  </section>;
}
