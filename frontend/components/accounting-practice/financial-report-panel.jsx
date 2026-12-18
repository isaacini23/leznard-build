'use client';

function amount(value, currency) {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN', maximumFractionDigits: 2 }).format(number);
}

function Rows({ rows = [], currency, valueKey = 'amount' }) {
  if (!Array.isArray(rows) || !rows.length) return <p className="py-3 text-sm text-slate-500">No balances for this section.</p>;
  const keys = rows.some((row) => 'debit' in row || 'credit' in row)
    ? ['code', 'name', 'debit', 'credit']
    : ['code', 'name', valueKey];
  return <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{keys.map((key) => <th key={key} className="px-3 py-2">{key.replaceAll('_', ' ')}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr key={row.code || row.name || index}>{keys.map((key) => <td key={key} className="px-3 py-2">{['debit', 'credit', valueKey].includes(key) ? amount(row[key], currency) : (row[key] ?? '—')}</td>)}</tr>)}</tbody></table></div>;
}

function Section({ title, rows, total, currency, valueKey = 'amount' }) {
  return <section className="rounded-xl border border-slate-200 bg-white"><div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3"><h4 className="text-sm font-semibold">{title}</h4>{total !== undefined && <span className="text-sm font-semibold tabular-nums">{amount(total, currency)}</span>}</div><div className="p-3"><Rows rows={rows} currency={currency} valueKey={valueKey}/></div></section>;
}

export default function FinancialReportPanel({ title, data, currency = 'NGN' }) {
  if (!data) return <section className="rounded-xl border border-dashed border-slate-300 p-4"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-slate-500">This report is not available under the current client permission grant.</p></section>;
  if (Array.isArray(data.rows)) return <div className="space-y-2"><Section title={title} rows={data.rows} currency={currency}/>{data.total_debit !== undefined && <div className="flex flex-wrap justify-end gap-4 text-sm font-semibold"><span>Debit: {amount(data.total_debit, currency)}</span><span>Credit: {amount(data.total_credit, currency)}</span><span>{data.balanced ? 'Balanced' : 'Out of balance'}</span></div>}</div>;
  if (data.assets || data.liabilities || data.equity) return <div className="space-y-3"><Section title="Assets" rows={data.assets} total={data.total_assets} currency={currency}/><Section title="Liabilities" rows={data.liabilities} total={data.total_liabilities} currency={currency}/><Section title="Equity" rows={data.equity} total={data.total_equity} currency={currency}/><p className="text-right text-sm font-semibold">Liabilities + equity: {amount(data.total_liabilities_and_equity, currency)} · {data.balanced ? 'Balanced' : 'Difference: ' + amount(data.difference, currency)}</p></div>;
  if (data.income || data.cost_of_sales || data.expenses) return <div className="space-y-3"><Section title="Income" rows={data.income} total={data.total_income} currency={currency}/><Section title="Cost of sales" rows={data.cost_of_sales} total={data.total_cost_of_sales} currency={currency}/><p className="text-right text-sm font-semibold">Gross profit: {amount(data.gross_profit, currency)}</p><Section title="Expenses" rows={data.expenses} total={data.total_expenses} currency={currency}/><p className="text-right text-sm font-semibold">Net profit: {amount(data.net_profit, currency)}</p></div>;
  if (data.operating || data.investing || data.financing || data.unclassified) return <div className="space-y-3"><p className="text-xs text-slate-500">Indirect method · {data.start_date} to {data.end_date}</p>{['operating', 'investing', 'financing', 'unclassified'].map((key) => <Section key={key} title={key} rows={data[key]?.accounts || []} total={data[key]?.total} currency={currency} valueKey="net_cash_flow"/>)}<p className="text-right text-sm font-semibold">Net change in cash: {amount(data.net_change_in_cash, currency)} · Closing cash: {amount(data.closing_cash_and_bank, currency)}</p></div>;
  const entries = Object.entries(data).filter(([, value]) => value !== null && typeof value !== 'object');
  return <section className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="font-semibold">{title}</h3><dl className="mt-3 grid gap-3 sm:grid-cols-2">{entries.map(([key, value]) => <div key={key}><dt className="text-xs capitalize text-slate-500">{key.replaceAll('_', ' ')}</dt><dd className="mt-1 text-sm font-semibold">{Number.isFinite(Number(value)) && String(value).trim() !== '' ? amount(value, currency) : String(value)}</dd></div>)}</dl></section>;
}
