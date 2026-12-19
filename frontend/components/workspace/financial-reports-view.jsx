'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, ArrowDownRight, ArrowUpRight, BookOpen, Download,
  FileBarChart, Landmark, Printer, RefreshCw, Scale, Wallet
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { rowsFrom } from '../../utils/workspace-module';

const REPORT_TABS = [
  { id: 'overview', label: 'Overview', report: true },
  { id: 'trial', label: 'Trial balance', report: true },
  { id: 'income', label: 'Profit & loss', report: true },
  { id: 'balance', label: 'Balance sheet', report: true },
  { id: 'cash', label: 'Cash flow', report: true },
  { id: 'ledger', label: 'General ledger', ledger: true },
  { id: 'records', label: 'Accounts & journals', records: true },
];

function localDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function previousYear(dateValue) {
  if (!dateValue) return '';
  const [year, month, day] = dateValue.split('-').map(Number);
  const previous = year - 1;
  const lastDay = new Date(previous, month, 0).getDate();
  const safeDay = Math.min(day, lastDay);
  return `${previous}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function moneyValue(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function formatMoney(value, currency) {
  const amount = moneyValue(value);
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency || 'NGN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency || ''} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim();
  }
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return '"' + text.replaceAll('"', '""') + '"';
}

function downloadCsv(filename, rows) {
  if (!rows?.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [headers.map(csvCell).join(','), ...rows.map((row) => headers.map((key) => csvCell(row[key])).join(','))].join('\r\n');
  const blob = new Blob([String.fromCharCode(0xFEFF), csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function Panel({ title, description, children, action }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {description && <p className="mt-1 text-xs text-slate-500">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ children = 'No records were returned for this period.' }) {
  return <p className="px-5 py-8 text-center text-sm text-slate-500">{children}</p>;
}

function Table({ columns, rows, empty = 'No records were returned for this period.' }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
          <tr>{columns.map((column) => <th key={column.key} className={`px-4 py-3 font-semibold ${column.align === 'right' ? 'text-right' : ''}`}>{column.label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, index) => (
            <tr key={row.id || row.code || row.journal_id || index} className="hover:bg-slate-50/70">
              {columns.map((column) => (
                <td key={column.key} className={`px-4 py-3 text-slate-700 ${column.align === 'right' ? 'text-right tabular-nums' : ''} ${column.muted ? 'text-slate-500' : ''}`}>
                  {column.render ? column.render(row[column.key], row) : (row[column.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

function Metric({ label, value, note, icon: Icon = FileBarChart, tone = 'violet' }) {
  const tones = {
    violet: 'bg-violet-50 text-violet-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    blue: 'bg-blue-50 text-blue-700',
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tones[tone] || tones.violet}`}><Icon size={16}/></span>
      </div>
      <p className="mt-3 text-xl font-semibold tracking-tight text-slate-900">{value}</p>
      {note && <p className="mt-1 text-[11px] text-slate-500">{note}</p>}
    </div>
  );
}

function Status({ balanced }) {
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${balanced ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{balanced ? 'Balanced' : 'Out of balance'}</span>;
}

function SectionRows({ title, rows, total, currency, amountKey = 'amount' }) {
  return (
    <div className="border-b border-slate-100 last:border-0">
      <div className="flex items-center justify-between gap-3 px-5 py-3">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">{title}</h4>
        {total !== undefined && <span className="text-xs font-semibold tabular-nums text-slate-800">{formatMoney(total, currency)}</span>}
      </div>
      {!rows?.length ? <p className="px-5 pb-4 text-xs text-slate-400">No entries.</p> : (
        <Table
          columns={[
            { key: 'code', label: 'Code' },
            { key: 'name', label: 'Account' },
            { key: amountKey, label: 'Amount', align: 'right', render: (value) => formatMoney(value, currency) },
          ]}
          rows={rows}
        />
      )}
    </div>
  );
}

function ComparativeSummary({ result, currency, metrics }) {
  if (!result?.current || !result?.comparison) return null;
  return (
    <div className="overflow-x-auto border-b border-slate-100">
      <table className="w-full min-w-[600px] text-left text-xs">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
          <tr><th className="px-5 py-3">Measure</th><th className="px-4 py-3 text-right">Current period</th><th className="px-4 py-3 text-right">Previous period</th><th className="px-4 py-3 text-right">Variance</th><th className="px-4 py-3 text-right">Change</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {metrics.map((metric) => {
            const current = metric.value(result.current);
            const prior = metric.value(result.comparison);
            const variance = result.variance?.[metric.key];
            const percent = result.variance_percent?.[metric.key];
            return <tr key={metric.key}>
              <td className="px-5 py-3 font-medium text-slate-700">{metric.label}</td>
              <td className="px-4 py-3 text-right tabular-nums">{formatMoney(current, currency)}</td>
              <td className="px-4 py-3 text-right tabular-nums">{formatMoney(prior, currency)}</td>
              <td className="px-4 py-3 text-right tabular-nums">{formatMoney(variance, currency)}</td>
              <td className="px-4 py-3 text-right tabular-nums">{percent === null || percent === undefined ? '—' : `${moneyValue(percent).toFixed(2)}%`}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function FinancialReportsView({ organizationId, permissions = [] }) {
  const can = (permission) => permissions.includes('*') || permissions.includes(permission);
  const canReports = can('reports.report.view');
  const canLedger = can('accounting.ledger.view');
  const canAccounts = can('accounting.account.view');
  const canJournals = can('accounting.journal.view');
  const today = useMemo(() => localDate(), []);
  const [startDate, setStartDate] = useState(() => `${today.slice(0, 4)}-01-01`);
  const [endDate, setEndDate] = useState(today);
  const [compare, setCompare] = useState(false);
  const [activeTab, setActiveTab] = useState(canReports ? 'overview' : 'ledger');
  const [recordsTab, setRecordsTab] = useState(canLedger ? 'balances' : canAccounts ? 'accounts' : 'journals');
  const [currency, setCurrency] = useState('NGN');
  const [data, setData] = useState({});
  const [accounts, setAccounts] = useState([]);
  const [journals, setJournals] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState('');
  const selectedAccountRef = useRef('');
  const [ledger, setLedger] = useState(null);
  const [loading, setLoading] = useState(false);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const tabs = useMemo(() => REPORT_TABS.filter((tab) =>
    (tab.report && canReports) || (tab.ledger && canLedger) || (tab.records && (canAccounts || canJournals || canLedger))
  ), [canReports, canLedger, canAccounts, canJournals]);

  useEffect(() => {
    if (!tabs.some((tab) => tab.id === activeTab)) setActiveTab(tabs[0]?.id || 'overview');
    if (recordsTab === 'balances' && !canLedger) setRecordsTab(canAccounts ? 'accounts' : 'journals');
    if (recordsTab === 'accounts' && !canAccounts) setRecordsTab(canLedger ? 'balances' : 'journals');
    if (recordsTab === 'journals' && !canJournals) setRecordsTab(canLedger ? 'balances' : 'accounts');
  }, [activeTab, tabs, recordsTab, canLedger, canAccounts, canJournals]);

  useEffect(() => {
    if (!organizationId) return;
    let alive = true;
    const params = new URLSearchParams({ start: startDate, end: endDate });
    const priorStart = previousYear(startDate);
    const priorEnd = previousYear(endDate);
    const asOf = endDate;
    const requests = [
      apiRequest('/organizations/current/', { organizationId }).catch(() => null),
      canReports ? apiRequest(`/reports/trial-balance/?as_of=${asOf}`, { organizationId }) : Promise.resolve(null),
      canReports ? apiRequest(`/reports/income-statement/?${params.toString()}`, { organizationId }) : Promise.resolve(null),
      canReports ? apiRequest(`/reports/balance-sheet/?as_of=${asOf}`, { organizationId }) : Promise.resolve(null),
      canReports ? apiRequest(`/reports/cash-flow/?${params.toString()}`, { organizationId }) : Promise.resolve(null),
      canLedger ? apiRequest(`/reports/account-balances/?as_of=${asOf}`, { organizationId }) : Promise.resolve(null),
      canAccounts ? apiRequest('/accounts/', { organizationId }) : Promise.resolve([]),
      canJournals ? apiRequest('/journals/?page_size=100', { organizationId }) : Promise.resolve([]),
      compare && canReports ? apiRequest(`/reports/comparative-income-statement/?start=${startDate}&end=${endDate}&compare_start=${priorStart}&compare_end=${priorEnd}`, { organizationId }) : Promise.resolve(null),
      compare && canReports ? apiRequest(`/reports/comparative-balance-sheet/?as_of=${asOf}&compare_as_of=${priorEnd}`, { organizationId }) : Promise.resolve(null),
      compare && canReports ? apiRequest(`/reports/comparative-cash-flow/?start=${startDate}&end=${endDate}&compare_start=${priorStart}&compare_end=${priorEnd}`, { organizationId }) : Promise.resolve(null),
    ];

    setLoading(true);
    setError('');
    Promise.allSettled(requests).then(async (results) => {
      if (!alive) return;
      const value = (index) => results[index]?.status === 'fulfilled' ? results[index].value : null;
      const failures = results.map((result, index) => result.status === 'rejected'
        ? `Request ${index + 1}: ${result.reason?.message || 'Unable to load'}`
        : null).filter(Boolean);
      const nextAccounts = rowsFrom(value(6));
      const balanceAccounts = value(5)?.accounts || [];
      const accountChoices = nextAccounts.length ? nextAccounts : balanceAccounts;
      setCurrency(value(0)?.base_currency || value(0)?.currency || 'NGN');
      setAccounts(accountChoices);
      setJournals(rowsFrom(value(7)));
      const nextData = {
        trial: value(1), income: value(2), balance: value(3), cash: value(4),
        accountBalances: value(5), comparativeIncome: value(8),
        comparativeBalance: value(9), comparativeCash: value(10),
      };
      setData(nextData);
      if (failures.length) setError(failures.join(' · '));
      const currentSelected = selectedAccountRef.current;
      const nextSelected = currentSelected && accountChoices.some((account) => account.id === currentSelected)
        ? currentSelected
        : (accountChoices[0]?.id || '');
      selectedAccountRef.current = nextSelected;
      setSelectedAccount(nextSelected);
      if (canLedger && nextSelected) {
        setLedgerLoading(true);
        try {
          const ledgerParams = new URLSearchParams({ account: nextSelected, start: startDate, end: endDate });
          const ledgerResult = await apiRequest(`/reports/general-ledger/?${ledgerParams.toString()}`, { organizationId });
          if (alive) setLedger(ledgerResult);
        } catch (ledgerError) {
          if (alive) setLedger(null);
          if (alive) setError((current) => [current, ledgerError.message].filter(Boolean).join(' · '));
        } finally {
          if (alive) setLedgerLoading(false);
        }
      } else {
        setLedger(null);
      }
    }).catch((loadError) => {
      if (alive) setError(loadError.message || 'Unable to load financial reports.');
    }).finally(() => {
      if (alive) setLoading(false);
    });

    return () => { alive = false; };
  }, [organizationId, startDate, endDate, compare, refreshKey, canReports, canLedger, canAccounts, canJournals]);

  const reloadLedger = async (accountId) => {
    if (!organizationId || !accountId || !canLedger) return;
    selectedAccountRef.current = accountId;
    setSelectedAccount(accountId);
    setLedgerLoading(true);
    try {
      const query = new URLSearchParams({ account: accountId, start: startDate, end: endDate });
      const result = await apiRequest(`/reports/general-ledger/?${query.toString()}`, { organizationId });
      setLedger(result);
    } catch (loadError) {
      setLedger(null);
      setError(loadError.message || 'Unable to load this account ledger.');
    } finally {
      setLedgerLoading(false);
    }
  };

  const exportRows = () => {
    if (activeTab === 'trial') {
      const rows = data.trial?.rows || [];
      return [...rows.map((row) => ({ code: row.code, account: row.name, category: row.category, debit: row.debit, credit: row.credit })),
        { code: '', account: 'TOTAL', category: '', debit: data.trial?.total_debit, credit: data.trial?.total_credit }];
    }
    if (activeTab === 'income') {
      const report = data.income || {};
      return [
        ...(report.income || []).map((row) => ({ section: 'Income', code: row.code, account: row.name, amount: row.amount })),
        ...(report.cost_of_sales || []).map((row) => ({ section: 'Cost of sales', code: row.code, account: row.name, amount: row.amount })),
        ...(report.expenses || []).map((row) => ({ section: 'Expenses', code: row.code, account: row.name, amount: row.amount })),
        { section: 'Summary', code: '', account: 'Net profit', amount: report.net_profit },
      ];
    }
    if (activeTab === 'balance') {
      const report = data.balance || {};
      return [
        ...(report.assets || []).map((row) => ({ section: 'Assets', code: row.code, account: row.name, amount: row.amount })),
        ...(report.liabilities || []).map((row) => ({ section: 'Liabilities', code: row.code, account: row.name, amount: row.amount })),
        ...(report.equity || []).map((row) => ({ section: 'Equity', code: row.code, account: row.name, amount: row.amount })),
      ];
    }
    if (activeTab === 'cash') {
      const report = data.cash || {};
      return [
        { section: 'Cash flow', item: 'Opening cash and bank', amount: report.opening_cash_and_bank },
        { section: 'Operating', item: 'Net profit', amount: report.operating?.net_profit },
        { section: 'Operating', item: 'Non-cash adjustments', amount: report.operating?.non_cash_adjustments?.total },
        { section: 'Operating', item: 'Working capital adjustment', amount: report.operating?.working_capital_adjustment },
        ...(report.operating?.working_capital_changes || []).map((row) => ({ section: 'Working capital', item: row.account_type, opening_balance: row.opening_balance, closing_balance: row.closing_balance, amount: row.cash_flow_adjustment })),
        { section: 'Operating', item: 'Total operating', amount: report.operating?.total },
        ...(report.investing?.accounts || []).map((row) => ({ section: 'Investing', item: row.name, amount: row.net_cash_flow })),
        ...(report.financing?.accounts || []).map((row) => ({ section: 'Financing', item: row.name, amount: row.net_cash_flow })),
        ...(report.unclassified?.accounts || []).map((row) => ({ section: 'Unclassified', item: row.name, amount: row.net_cash_flow })),
        { section: 'Cash flow', item: 'Net change in cash', amount: report.net_change_in_cash },
        { section: 'Cash flow', item: 'Closing cash and bank', amount: report.closing_cash_and_bank },
      ];
    }
    if (activeTab === 'ledger') {
      return (ledger?.entries || []).map((row) => ({
        date: row.date, reference: row.reference, description: row.description,
        debit: row.debit, credit: row.credit, running_balance: row.running_balance,
      }));
    }
    if (activeTab === 'records' && recordsTab === 'balances') {
      return (data.accountBalances?.accounts || []).map((row) => ({
        code: row.code, account: row.name, category: row.category,
        debit_total: row.debit_total, credit_total: row.credit_total, balance: row.balance,
      }));
    }
    if (activeTab === 'records' && recordsTab === 'accounts') {
      return accounts.map((row) => ({ code: row.code, account: row.name, category: row.category, type: row.account_type, status: row.is_active ? 'Active' : 'Inactive' }));
    }
    if (activeTab === 'records' && recordsTab === 'journals') {
      return journals.map((row) => ({ date: row.entry_date, reference: row.reference, description: row.description, status: row.status, currency: row.currency }));
    }
    return [];
  };

  const doExport = () => {
    const rows = exportRows();
    if (rows.length) downloadCsv(`leznard-${activeTab}-${endDate}.csv`, rows);
  };

  const incomeMetrics = [
    { key: 'total_income', label: 'Revenue', value: (report) => report.total_income },
    { key: 'gross_profit', label: 'Gross profit', value: (report) => report.gross_profit },
    { key: 'total_expenses', label: 'Expenses', value: (report) => report.total_expenses },
    { key: 'net_profit', label: 'Net profit', value: (report) => report.net_profit },
  ];
  const balanceMetrics = [
    { key: 'total_assets', label: 'Assets', value: (report) => report.total_assets },
    { key: 'total_liabilities', label: 'Liabilities', value: (report) => report.total_liabilities },
    { key: 'total_equity', label: 'Equity', value: (report) => report.total_equity },
  ];
  const cashMetrics = [
    { key: 'opening_cash_and_bank', label: 'Opening cash', value: (report) => report.opening_cash_and_bank },
    { key: 'operating', label: 'Operating cash flow', value: (report) => report.operating?.total },
    { key: 'investing', label: 'Investing cash flow', value: (report) => report.investing?.total },
    { key: 'financing', label: 'Financing cash flow', value: (report) => report.financing?.total },
    { key: 'net_change_in_cash', label: 'Net change', value: (report) => report.net_change_in_cash },
    { key: 'closing_cash_and_bank', label: 'Closing cash', value: (report) => report.closing_cash_and_bank },
  ];

  const reportPeriod = `${startDate} to ${endDate}`;
  const ledgerEntries = ledger?.entries || [];
  const accountBalanceRows = data.accountBalances?.accounts || [];

  return (
    <>
    <style jsx global>{`
      @media print {
        body * { visibility: hidden !important; }
        #leznard-financial-report, #leznard-financial-report * { visibility: visible !important; }
        #leznard-financial-report { position: absolute; inset: 0; width: 100%; padding: 24px; background: #fff; }
        #leznard-financial-report .leznard-no-print { display: none !important; }
      }
    `}</style>
    <div id="leznard-financial-report" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700"><FileBarChart size={18}/></span><div><h2 className="text-lg font-semibold text-slate-900">Financial reports</h2><p className="mt-0.5 text-xs text-slate-500">Financial statements and ledger activity for the selected company.</p></div></div>
        </div>
        <div className="leznard-no-print flex items-center gap-2">
          <button type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={14} className={loading ? 'animate-spin' : ''}/> Refresh</button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Printer size={14}/> Print / Save PDF</button>
          <button type="button" onClick={doExport} disabled={loading || !exportRows().length} className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"><Download size={14}/> Export CSV</button>
        </div>
      </div>

      <div className="leznard-no-print rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto] lg:items-end">
          <label className="text-xs font-medium text-slate-600">Period start<input type="date" required value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"/></label>
          <label className="text-xs font-medium text-slate-600">Period end / statement date<input type="date" required value={endDate} min={startDate} max={today} onChange={(event) => setEndDate(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"/></label>
          {canReports && <label className="flex items-center gap-2 pb-2 text-xs font-medium text-slate-600"><input type="checkbox" checked={compare} onChange={(event) => setCompare(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-violet-700"/> Compare with previous year</label>}
          <p className="pb-2 text-[11px] text-slate-400">Amounts in {currency}</p>
        </div>
        {compare && <p className="mt-2 text-[11px] text-slate-500">Comparison: {previousYear(startDate)} to {previousYear(endDate)}.</p>}
      </div>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800"><AlertCircle size={15} className="mt-0.5 shrink-0"/><span>{error}</span></div>}

      <div className="leznard-no-print flex gap-1 overflow-x-auto border-b border-slate-200 pb-1">
        {tabs.map((tab) => <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`shrink-0 rounded-t-lg px-3 py-2.5 text-xs font-semibold ${activeTab === tab.id ? 'border-b-2 border-violet-700 bg-violet-50 text-violet-800' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}>{tab.label}</button>)}
      </div>

      {loading && !Object.keys(data).length ? <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center text-sm text-slate-500"><RefreshCw className="mx-auto mb-2 animate-spin" size={18}/>Loading financial information…</div> : null}

      {activeTab === 'overview' && canReports && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Revenue" value={formatMoney(data.income?.total_income, currency)} note={reportPeriod} icon={ArrowUpRight} tone="emerald"/>
          <Metric label="Net profit" value={formatMoney(data.income?.net_profit, currency)} note="For selected period" icon={Scale} tone="violet"/>
          <Metric label="Total assets" value={formatMoney(data.balance?.total_assets, currency)} note={`As at ${endDate}`} icon={Landmark} tone="blue"/>
          <Metric label="Closing cash" value={formatMoney(data.cash?.closing_cash_and_bank, currency)} note="Cash and bank balances" icon={Wallet} tone="amber"/>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Profit & loss snapshot" description={reportPeriod}>
            <div className="divide-y divide-slate-100">
              {[['Total income', data.income?.total_income], ['Cost of sales', data.income?.total_cost_of_sales], ['Gross profit', data.income?.gross_profit], ['Operating expenses', data.income?.total_expenses], ['Net profit', data.income?.net_profit]].map(([label, value]) => <div key={label} className="flex justify-between gap-3 px-5 py-3 text-xs"><span className="text-slate-600">{label}</span><strong className="tabular-nums text-slate-900">{formatMoney(value, currency)}</strong></div>)}
            </div>
          </Panel>
          <Panel title="Position snapshot" description={`As at ${endDate}`} action={data.balance && <Status balanced={data.balance.balanced}/>}>
            <div className="divide-y divide-slate-100">
              {[['Total assets', data.balance?.total_assets], ['Total liabilities', data.balance?.total_liabilities], ['Total equity', data.balance?.total_equity], ['Liabilities + equity', data.balance?.total_liabilities_and_equity], ['Difference', data.balance?.difference]].map(([label, value]) => <div key={label} className="flex justify-between gap-3 px-5 py-3 text-xs"><span className="text-slate-600">{label}</span><strong className="tabular-nums text-slate-900">{formatMoney(value, currency)}</strong></div>)}
            </div>
          </Panel>
        </div>
        {data.trial && <Panel title="Trial balance control" description={`As at ${data.trial.as_of}`} action={<Status balanced={data.trial.balanced}/>}>
          <div className="grid gap-3 p-5 sm:grid-cols-2"><Metric label="Total debit" value={formatMoney(data.trial.total_debit, currency)} icon={ArrowUpRight}/><Metric label="Total credit" value={formatMoney(data.trial.total_credit, currency)} icon={ArrowDownRight}/></div>
        </Panel>}
      </>}

      {activeTab === 'trial' && canReports && <Panel title="Trial balance" description={`Account balances as at ${endDate}. Only posted and reversed journal entries are included.`} action={data.trial && <Status balanced={data.trial.balanced}/>}>
        <Table columns={[
          { key: 'code', label: 'Code' }, { key: 'name', label: 'Account' }, { key: 'category', label: 'Category' },
          { key: 'debit', label: 'Debit', align: 'right', render: (value) => formatMoney(value, currency) },
          { key: 'credit', label: 'Credit', align: 'right', render: (value) => formatMoney(value, currency) },
        ]} rows={data.trial?.rows || []}/>
        {data.trial && <div className="flex flex-wrap justify-end gap-6 border-t border-slate-100 bg-slate-50 px-5 py-4 text-xs"><span>Total debit <strong className="ml-2">{formatMoney(data.trial.total_debit, currency)}</strong></span><span>Total credit <strong className="ml-2">{formatMoney(data.trial.total_credit, currency)}</strong></span></div>}
      </Panel>}

      {activeTab === 'income' && canReports && <Panel title="Profit and loss statement" description={reportPeriod}>
        {compare && <ComparativeSummary result={data.comparativeIncome} currency={currency} metrics={incomeMetrics}/>}
        <SectionRows title="Income" rows={data.income?.income} total={data.income?.total_income} currency={currency}/>
        <SectionRows title="Cost of sales" rows={data.income?.cost_of_sales} total={data.income?.total_cost_of_sales} currency={currency}/>
        <div className="flex justify-between border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs"><span className="font-semibold text-slate-700">Gross profit</span><strong>{formatMoney(data.income?.gross_profit, currency)}</strong></div>
        <SectionRows title="Expenses" rows={data.income?.expenses} total={data.income?.total_expenses} currency={currency}/>
        <div className="flex justify-between bg-violet-50 px-5 py-4 text-sm"><span className="font-semibold text-violet-900">Net profit</span><strong className="text-violet-900">{formatMoney(data.income?.net_profit, currency)}</strong></div>
      </Panel>}

      {activeTab === 'balance' && canReports && <Panel title="Balance sheet" description={`Financial position as at ${endDate}`} action={data.balance && <Status balanced={data.balance.balanced}/>}>
        {compare && <ComparativeSummary result={data.comparativeBalance} currency={currency} metrics={balanceMetrics}/>}
        <SectionRows title="Assets" rows={data.balance?.assets} total={data.balance?.total_assets} currency={currency}/>
        <SectionRows title="Liabilities" rows={data.balance?.liabilities} total={data.balance?.total_liabilities} currency={currency}/>
        <SectionRows title="Equity" rows={data.balance?.equity} total={data.balance?.total_equity} currency={currency}/>
        <div className="flex flex-wrap justify-between gap-3 bg-slate-50 px-5 py-4 text-xs"><span className="font-semibold text-slate-700">Total liabilities and equity</span><strong>{formatMoney(data.balance?.total_liabilities_and_equity, currency)}</strong><span className="text-slate-500">Difference: {formatMoney(data.balance?.difference, currency)}</span></div>
      </Panel>}

      {activeTab === 'cash' && canReports && <Panel title="Cash flow statement" description={`${reportPeriod} · ${data.cash?.method || 'Indirect'} method`}>
        {compare && <ComparativeSummary result={data.comparativeCash} currency={currency} metrics={cashMetrics}/>}
        <div className="divide-y divide-slate-100">
          <div className="flex justify-between px-5 py-3 text-xs"><span className="font-medium text-slate-600">Opening cash and bank</span><strong>{formatMoney(data.cash?.opening_cash_and_bank, currency)}</strong></div>
          <div className="px-5 py-4">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Operating activities</h4>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-600">Net profit</span><span>{formatMoney(data.cash?.operating?.net_profit, currency)}</span></div>
              <div className="flex justify-between"><span className="text-slate-600">Non-cash adjustments</span><span>{formatMoney(data.cash?.operating?.non_cash_adjustments?.total, currency)}</span></div>
              <div className="flex justify-between"><span className="text-slate-600">Working capital adjustment</span><span>{formatMoney(data.cash?.operating?.working_capital_adjustment, currency)}</span></div>
              {(data.cash?.operating?.other_operating_adjustments || []).map((row) => <div key={row.name} className="flex justify-between"><span className="text-slate-600">{row.name}</span><span>{formatMoney(row.amount, currency)}</span></div>)}
              <div className="flex justify-between border-t border-slate-100 pt-2 font-semibold"><span>Net cash from operating activities</span><span>{formatMoney(data.cash?.operating?.total, currency)}</span></div>
            </div>
            {!!data.cash?.operating?.working_capital_changes?.length && <div className="mt-4"><p className="mb-2 text-[11px] font-semibold text-slate-500">Working capital movements</p><Table columns={[{key:'account_type',label:'Account type'},{key:'opening_balance',label:'Opening',align:'right',render:(v)=>formatMoney(v,currency)},{key:'closing_balance',label:'Closing',align:'right',render:(v)=>formatMoney(v,currency)},{key:'cash_flow_adjustment',label:'Cash adjustment',align:'right',render:(v)=>formatMoney(v,currency)}]} rows={data.cash.operating.working_capital_changes}/></div>}
          </div>
          {[
            ['Investing activities', data.cash?.investing],
            ['Financing activities', data.cash?.financing],
            ['Unclassified cash movements', data.cash?.unclassified],
          ].map(([title, group]) => <div key={title} className="px-5 py-4"><div className="flex justify-between gap-3"><h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">{title}</h4><strong className="text-xs">{formatMoney(group?.total, currency)}</strong></div>{group?.accounts?.length > 0 && <div className="mt-3"><Table columns={[{key:'name',label:'Account / description'},{key:'net_cash_flow',label:'Net cash flow',align:'right',render:(v)=>formatMoney(v,currency)}]} rows={group.accounts}/></div>}</div>)}
          <div className="flex justify-between bg-slate-50 px-5 py-3 text-xs font-semibold"><span>Net change in cash</span><span>{formatMoney(data.cash?.net_change_in_cash, currency)}</span></div>
          <div className="flex justify-between px-5 py-3 text-xs font-semibold"><span>Closing cash and bank</span><span>{formatMoney(data.cash?.closing_cash_and_bank, currency)}</span></div>
        </div>
        {data.cash?.classification_note && <p className="border-t border-slate-100 px-5 py-3 text-[11px] leading-5 text-slate-500">{data.cash.classification_note}</p>}
      </Panel>}

      {activeTab === 'ledger' && canLedger && <Panel title="General ledger" description="Account transactions with opening, running and closing balances.">
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4">
          <label className="min-w-[240px] flex-1 text-xs font-medium text-slate-600">Account<select value={selectedAccount} onChange={(event) => reloadLedger(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select an account</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</select></label>
          <div className="text-[11px] text-slate-500">Period: {reportPeriod}</div>
        </div>
        {ledgerLoading ? <Empty>Loading account ledger…</Empty> : ledger ? <>
          <div className="grid gap-3 p-4 sm:grid-cols-3">
            <Metric label="Opening balance" value={formatMoney(ledger.opening_balance, currency)} icon={Wallet}/>
            <Metric label="Period closing balance" value={formatMoney(ledger.closing_balance, currency)} icon={Scale}/>
            <Metric label="Transactions" value={String(ledger.entries?.length || 0)} icon={BookOpen}/>
          </div>
          <Table columns={[
            {key:'date',label:'Date'},{key:'reference',label:'Reference'},
            {key:'description',label:'Description'},
            {key:'debit',label:'Debit',align:'right',render:(v)=>formatMoney(v,currency)},
            {key:'credit',label:'Credit',align:'right',render:(v)=>formatMoney(v,currency)},
            {key:'running_balance',label:'Running balance',align:'right',render:(v)=>formatMoney(v,currency)},
          ]} rows={ledgerEntries}/>
        </> : <Empty>{selectedAccount ? 'No ledger entries were returned for this account and period.' : 'Select an account to view its ledger.'}</Empty>}
      </Panel>}

      {activeTab === 'records' && <Panel title="Accounting records" description="Existing chart of accounts, posted account balances and journal history.">
        <div className="flex gap-1 border-b border-slate-100 px-4 pt-3">
          {canLedger && <button type="button" onClick={() => setRecordsTab('balances')} className={`rounded-t-lg px-3 py-2 text-xs font-semibold ${recordsTab === 'balances' ? 'bg-violet-50 text-violet-800' : 'text-slate-500'}`}>Account balances</button>}
          {canAccounts && <button type="button" onClick={() => setRecordsTab('accounts')} className={`rounded-t-lg px-3 py-2 text-xs font-semibold ${recordsTab === 'accounts' ? 'bg-violet-50 text-violet-800' : 'text-slate-500'}`}>Chart of accounts</button>}
          {canJournals && <button type="button" onClick={() => setRecordsTab('journals')} className={`rounded-t-lg px-3 py-2 text-xs font-semibold ${recordsTab === 'journals' ? 'bg-violet-50 text-violet-800' : 'text-slate-500'}`}>Journal entries</button>}
        </div>
        {recordsTab === 'balances' && canLedger && <Table columns={[
          {key:'code',label:'Code'},{key:'name',label:'Account'},{key:'category',label:'Category'},
          {key:'debit_total',label:'Debit total',align:'right',render:(v)=>formatMoney(v,currency)},
          {key:'credit_total',label:'Credit total',align:'right',render:(v)=>formatMoney(v,currency)},
          {key:'balance',label:'Net balance',align:'right',render:(v)=>formatMoney(v,currency)},
        ]} rows={accountBalanceRows}/>}
        {recordsTab === 'accounts' && canAccounts && <Table columns={[
          {key:'code',label:'Code'},{key:'name',label:'Account'},{key:'category',label:'Category'},
          {key:'account_type',label:'Account type'},{key:'normal_balance',label:'Normal balance'},
          {key:'is_active',label:'Status',render:(v)=>v ? 'Active' : 'Inactive'},
        ]} rows={accounts}/>}
        {recordsTab === 'journals' && canJournals && <Table columns={[
          {key:'entry_date',label:'Date'},{key:'reference',label:'Reference'},
          {key:'description',label:'Description'},{key:'status',label:'Status'},
          {key:'currency',label:'Currency'},
          {key:'lines',label:'Lines',render:(lines)=>Array.isArray(lines) ? lines.length : '—'},
        ]} rows={journals}/>}
        {recordsTab === 'journals' && canJournals && <p className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">Showing the first page returned by the existing journal API. Use the journal workflow to create, post or reverse entries.</p>}
      </Panel>}
    </div>
    </>
  );
}
