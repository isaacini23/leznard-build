import { FileText } from 'lucide-react';
import { pretty } from '../../utils/accounting-practice';

export function StatePill({ value }) {
  const good = ['active', 'accepted'].includes(value);
  const bad = ['revoked', 'expired', 'declined'].includes(value);
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${good ? 'bg-emerald-50 text-emerald-700' : bad ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{pretty(value)}</span>;
}

export function Empty({ title, description }) {
  return <div className="rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center">
    <FileText className="mx-auto text-slate-400" size={24} />
    <p className="mt-3 text-sm font-semibold text-slate-800">{title}</p>
    <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{description}</p>
  </div>;
}
