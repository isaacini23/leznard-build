// Small presentational primitives shared by renter-portal sections.
export function Status({ value }) {
  const styles = {
    active: 'bg-emerald-50 text-emerald-700',
    paid: 'bg-emerald-50 text-emerald-700',
    completed: 'bg-emerald-50 text-emerald-700',
    overdue: 'bg-rose-50 text-rose-700',
    due: 'bg-amber-50 text-amber-700',
    part_paid: 'bg-sky-50 text-sky-700',
    pending: 'bg-amber-50 text-amber-700',
    in_progress: 'bg-blue-50 text-blue-700',
  };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${styles[value] || 'bg-slate-100 text-slate-600'}`}>{String(value || 'unknown').replaceAll('_', ' ')}</span>;
}

export function Stat({ label, value, detail, icon: Icon }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex items-center justify-between"><p className="text-sm text-slate-500">{label}</p><span className="rounded-xl bg-violet-50 p-2 text-violet-700"><Icon size={18} /></span></div>
    <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">{value}</p>
    {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
  </div>;
}
