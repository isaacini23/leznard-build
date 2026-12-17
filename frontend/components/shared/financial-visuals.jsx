// Shared financial display components used across workspace screens.

// ============================================================================
// 3. HELPER FORMATTERS & REUSABLE UI COMPONENTS
// ============================================================================

export const formatCurrency = (num) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2
  }).format(num);
};

export const StatusBadge = ({ status }) => {
  const styles = {
    Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Occupied: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Healthy: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'In Stock': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'On Schedule': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
    Urgent: 'bg-rose-50 text-rose-700 border-rose-200',
    'Low Stock': 'bg-amber-50 text-amber-700 border-amber-200',
    'Cost Watch': 'bg-amber-50 text-amber-700 border-amber-200',
    'Expiring Soon': 'bg-amber-50 text-amber-700 border-amber-200',
    Unpaid: 'bg-amber-50 text-amber-700 border-amber-200',
    'In Progress': 'bg-purple-50 text-purple-700 border-purple-200',
    Scheduled: 'bg-purple-50 text-purple-700 border-purple-200',
    Draft: 'bg-slate-100 text-slate-600 border-slate-200',
    Vacant: 'bg-slate-100 text-slate-600 border-slate-200'
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5 opacity-80" />
      {status}
    </span>
  );
};

// Crisp Dual-Series SVG Bar Chart
export const FinancialBarChart = ({ title, data, revLabel = 'Revenue', expLabel = 'Expenses' }) => {
  const maxVal = Math.max(...data.flatMap((d) => [d.rev, d.exp])) * 1.12;

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">Accrual basis • Isolated tenant ledger</p>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          <span className="flex items-center gap-1.5 text-slate-700">
            <span className="w-2.5 h-2.5 rounded-xs bg-purple-600 inline-block" />
            {revLabel}
          </span>
          <span className="flex items-center gap-1.5 text-slate-700">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
            {expLabel}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-6 gap-3 sm:gap-6 items-end h-48 pt-4 border-b border-slate-100 px-2">
        {data.map((item, idx) => {
          const revPct = Math.round((item.rev / maxVal) * 100);
          const expPct = Math.round((item.exp / maxVal) * 100);
          return (
            <div key={idx} className="flex flex-col items-center h-full justify-end group">
              <div className="flex items-end justify-center gap-1.5 w-full h-36">
                <div
                  style={{ height: `${revPct}%` }}
                  title={`${revLabel}: ${formatCurrency(item.rev)}`}
                  className="w-3.5 sm:w-5 bg-purple-600 hover:bg-purple-700 rounded-t-sm transition-all duration-300 relative"
                />
                <div
                  style={{ height: `${expPct}%` }}
                  title={`${expLabel}: ${formatCurrency(item.exp)}`}
                  className="w-3.5 sm:w-5 bg-emerald-500 hover:bg-emerald-600 rounded-t-sm transition-all duration-300 relative"
                />
              </div>
              <span className="text-xs font-medium text-slate-500 mt-2.5">{item.label}</span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-xs text-slate-500 mt-3 pt-1">
        <span>Peak Period: {formatCurrency(Math.max(...data.map((d) => d.rev)))}</span>
        <span className="text-emerald-700 font-medium">Net Positive Operating Cashflow</span>
      </div>
    </div>
  );
};

