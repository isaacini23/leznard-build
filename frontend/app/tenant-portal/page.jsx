'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '../../lib/api';
import {
  Building2, CalendarDays, CheckCircle2, Clock3, FileText, Home,
  Loader2, LogOut, Plus, Receipt, ShieldCheck, Wrench, X
} from 'lucide-react';

const money = (value, currency = 'NGN') => {
  const amount = Number(value || 0);
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN', maximumFractionDigits: 2 }).format(amount);
};
const date = (value) => value ? new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const list = (payload) => Array.isArray(payload) ? payload : payload?.results || [];

function Status({ value }) {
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

function Stat({ label, value, detail, icon: Icon }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex items-center justify-between"><p className="text-sm text-slate-500">{label}</p><span className="rounded-xl bg-violet-50 p-2 text-violet-700"><Icon size={18} /></span></div>
    <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">{value}</p>
    {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
  </div>;
}

export default function TenantPortalPage() {
  const [token, setToken] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [companies, setCompanies] = useState([]);
  const [home, setHome] = useState(null);
  const [rent, setRent] = useState([]);
  const [deposit, setDeposit] = useState(null);
  const [maintenance, setMaintenance] = useState([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showRepair, setShowRepair] = useState(false);
  const [repair, setRepair] = useState({ unit: '', title: '', description: '', category: 'other', priority: 'normal' });

  const loadPortal = useCallback(async (id) => {
    setLoading(true);
    setError('');
    try {
      const suffix = id ? `?company=${encodeURIComponent(id)}` : '';
      const [homeData, rentData, depositData, maintenanceData] = await Promise.all([
        apiRequest(`/portal/${suffix}`),
        apiRequest(`/portal/rent/${suffix}`),
        apiRequest(`/portal/deposit/${suffix}`),
        apiRequest(`/portal/maintenance/${suffix}`)
      ]);
      setHome(homeData);
      setRent(list(rentData));
      setDeposit(depositData);
      setMaintenance(list(maintenanceData));
      setCompanyId(id || '');
      if (id) window.sessionStorage.setItem('leznard:portalCompanyId', id);
    } catch (err) {
      setHome(null);
      setError(err.message || 'Unable to load your tenant portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initialisePortal() {
      setLoading(true);
      setError('');
      try {
        const available = list(await apiRequest('/portal/companies/'));
        if (!active) return;
        setCompanies(available);
        const saved = window.sessionStorage.getItem('leznard:portalCompanyId') || '';
        const selected = available.find((item) => String(item.id) === saved) || available[0];
        if (selected) {
          await loadPortal(selected.id);
        } else {
          setHome(null);
          setCompanyId('');
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setHome(null);
          setError(err.message || 'Unable to load your tenant portal. Please sign in first.');
          setLoading(false);
        }
      }
    }
    initialisePortal();
    return () => { active = false; };
  }, [loadPortal]);

  const outstanding = useMemo(() => rent.reduce((sum, row) => sum + Number(row.balance || 0), 0), [rent]);
  const activeTenancy = home?.tenancies?.find((item) => item.status === 'active') || home?.tenancies?.[0];
  const formatMoney = (value) => money(value, home?.base_currency || 'NGN');

  const acceptInvite = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest('/portal/accept/', { method: 'POST', body: { token: token.trim() } });
      setToken('');
      const available = list(await apiRequest('/portal/companies/'));
      setCompanies(available);
      await loadPortal(result.company);
      setNotice('Your invitation was accepted. Welcome to your tenant portal.');
    } catch (err) {
      setError(err.message || 'We could not accept that invitation.');
    } finally {
      setBusy(false);
    }
  };

  const submitRepair = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/portal/maintenance/${companyId ? `?company=${encodeURIComponent(companyId)}` : ''}`, {
        method: 'POST', body: repair
      });
      setRepair({ unit: '', title: '', description: '', category: 'other', priority: 'normal' });
      setShowRepair(false);
      const updated = await apiRequest(`/portal/maintenance/?company=${encodeURIComponent(companyId)}`);
      setMaintenance(list(updated));
      setNotice('Your maintenance request has been sent to the property manager.');
    } catch (err) {
      setError(err.message || 'Could not submit your maintenance request.');
    } finally {
      setBusy(false);
    }
  };

  const nav = [
    { id: 'overview', label: 'Overview', icon: Home },
    { id: 'rent', label: 'Rent & payments', icon: Receipt },
    { id: 'deposit', label: 'Security deposit', icon: ShieldCheck },
    { id: 'maintenance', label: 'Maintenance', icon: Wrench },
  ];

  return <div className="min-h-screen bg-[#f7f7fb] text-slate-900">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-700 text-white"><Building2 size={19} /></span>
          <span className="text-lg font-bold tracking-tight">LEZNARD<span className="ml-1 text-violet-700">.</span></span>
          <span className="hidden rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700 sm:inline">Tenant Portal</span>
        </Link>
        <div className="flex items-center gap-2">
          {companies.length > 1 && <select aria-label="Select tenant company" value={companyId} onChange={(event) => loadPortal(event.target.value)} className="max-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select>}
          <Link href="/" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"><LogOut size={16} /> Main app</Link>
        </div>
      </div>
    </header>

    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {error && <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><X size={17} className="mt-0.5 shrink-0" />{error}</div>}
      {notice && <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"><CheckCircle2 size={17} />{notice}</div>}

      {loading ? <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-slate-500"><Loader2 className="animate-spin" size={20} />Loading your portal…</div> : !home ? (
        <div className="mx-auto mt-12 max-w-xl rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-700"><ShieldCheck size={24} /></div>
          <h1 className="text-2xl font-semibold tracking-tight">Access your rented home</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Sign in to Leznard first, then enter the one-time invitation code provided by your property manager.</p>
          <form onSubmit={acceptInvite} className="mt-7 space-y-3">
            <label htmlFor="portal-token" className="block text-sm font-medium text-slate-700">Invitation code</label>
            <textarea id="portal-token" required value={token} onChange={(e) => setToken(e.target.value)} rows={3} placeholder="Paste your tenant portal invitation code" className="w-full rounded-xl border border-slate-300 px-3 py-3 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100" />
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-3 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">{busy && <Loader2 size={16} className="animate-spin" />}Activate tenant access</button>
          </form>
          <p className="mt-5 text-center text-xs text-slate-500">Need an account? <Link href="/" className="font-semibold text-violet-700 hover:underline">Sign in or register</Link> before activating your invitation.</p>
        </div>
      ) : (
        <>
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-medium text-violet-700">Tenant portal</p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight">Welcome, {home.tenant}</h1>
              <p className="mt-2 text-sm text-slate-500">{home.company} · Your tenancy information in one place.</p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500"><ShieldCheck size={16} className="text-emerald-600" />Private access to your records</div>
          </div>

          <nav className="mb-6 flex gap-2 overflow-x-auto pb-1">
            {nav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setActiveTab(id)} className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${activeTab === id ? 'bg-violet-700 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}><Icon size={16} />{label}</button>)}
          </nav>

          {activeTab === 'overview' && <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat label="Outstanding rent" value={formatMoney(outstanding)} detail="Across posted rent invoices" icon={Receipt} />
              <Stat label="Tenancy status" value={activeTenancy?.status || 'No tenancy'} detail={activeTenancy ? `Since ${date(activeTenancy.start_date)}` : 'Contact your property manager'} icon={Home} />
              <Stat label="Security deposit held" value={formatMoney(deposit?.held)} detail="Based on recorded deposit transactions" icon={ShieldCheck} />
              <Stat label="Maintenance requests" value={maintenance.length} detail="Requests submitted by you" icon={Wrench} />
            </div>
            <div className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Your tenancy</h2><Status value={activeTenancy?.status} /></div>
                {activeTenancy ? <div className="grid gap-4 sm:grid-cols-2">
                  <div><p className="text-xs text-slate-500">Property</p><p className="mt-1 font-medium">{activeTenancy.property}</p></div>
                  <div><p className="text-xs text-slate-500">Unit</p><p className="mt-1 font-medium">{activeTenancy.unit}</p></div>
                  <div><p className="text-xs text-slate-500">Rent amount</p><p className="mt-1 font-medium">{formatMoney(activeTenancy.rent_amount)}</p></div>
                  <div><p className="text-xs text-slate-500">Payment frequency</p><p className="mt-1 font-medium capitalize">{String(activeTenancy.rent_frequency || '').replaceAll('_', ' ') || '—'}</p></div>
                  <div><p className="text-xs text-slate-500">Start date</p><p className="mt-1 font-medium">{date(activeTenancy.start_date)}</p></div>
                  <div><p className="text-xs text-slate-500">End date</p><p className="mt-1 font-medium">{date(activeTenancy.end_date)}</p></div>
                </div> : <p className="text-sm text-slate-500">No tenancy is currently linked to this portal.</p>}
              </section>
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold">Recent rent activity</h2>
                <div className="mt-4 space-y-3">
                  {rent.slice(0, 4).map((row) => <div key={row.invoice_number} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"><div className="min-w-0"><p className="truncate text-sm font-medium">{row.invoice_number}</p><p className="text-xs text-slate-500">Due {date(row.due_date)}</p></div><div className="text-right"><p className="text-sm font-semibold">{formatMoney(row.balance)}</p><Status value={row.status} /></div></div>)}
                  {!rent.length && <p className="text-sm text-slate-500">No posted rent invoices yet.</p>}
                </div>
              </section>
            </div>
          </>}

          {activeTab === 'rent' && <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5"><h2 className="font-semibold">Rent & payment history</h2><p className="mt-1 text-sm text-slate-500">Posted rent invoices and payment allocations recorded by your property manager.</p></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{['Invoice','Property / unit','Period','Due date','Amount','Paid','Balance','Status'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rent.map((row) => <tr key={row.invoice_number}><td className="px-4 py-3 font-medium">{row.invoice_number}</td><td className="px-4 py-3">{row.property}<span className="block text-xs text-slate-500">{row.unit}</span></td><td className="px-4 py-3 whitespace-nowrap">{date(row.period_start)} – {date(row.period_end)}</td><td className="px-4 py-3 whitespace-nowrap">{date(row.due_date)}</td><td className="px-4 py-3">{formatMoney(row.amount)}</td><td className="px-4 py-3">{formatMoney(row.paid)}</td><td className="px-4 py-3 font-semibold">{formatMoney(row.balance)}</td><td className="px-4 py-3"><Status value={row.status} /></td></tr>)}</tbody></table></div>
            {!rent.length && <p className="p-8 text-center text-sm text-slate-500">No posted rent invoices found.</p>}
          </section>}

          {activeTab === 'deposit' && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold">Security deposit</h2><p className="mt-1 text-sm text-slate-500">Your deposit position from recorded receipts, deductions and refunds.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {['agreed','received','deducted','refunded','held'].map((key) => <div key={key} className="rounded-xl bg-slate-50 p-4"><p className="text-xs capitalize text-slate-500">{key}</p><p className="mt-2 text-lg font-semibold">{formatMoney(deposit?.[key])}</p></div>)}
            </div>
            <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Date</th><th>Type</th><th>Amount</th><th>Reference</th><th>Notes</th></tr></thead><tbody className="divide-y divide-slate-100">{(deposit?.transactions || []).map((item) => <tr key={item.id}><td className="py-3">{date(item.transaction_date)}</td><td className="capitalize">{String(item.kind || '').replaceAll('_',' ')}</td><td>{formatMoney(item.amount)}</td><td>{'—'}</td><td>{item.reason || '—'}</td></tr>)}</tbody></table></div>
            {!(deposit?.transactions || []).length && <p className="py-6 text-sm text-slate-500">No deposit transactions recorded.</p>}
          </section>}

          {activeTab === 'maintenance' && <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center"><div><h2 className="font-semibold">Maintenance requests</h2><p className="mt-1 text-sm text-slate-500">Report a repair for a home you currently rent and follow its progress.</p></div><button onClick={() => setShowRepair(true)} disabled={!home.tenancies?.some((item) => item.status === 'active' && item.unit_id)} className="flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"><Plus size={16} />Report a repair</button></div>
            <div className="divide-y divide-slate-100">{maintenance.map((item) => <div key={item.id} className="flex flex-col justify-between gap-2 p-5 sm:flex-row sm:items-center"><div><p className="font-medium">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.unit_label || 'Unit'} · Reported {date(item.reported_date)} · {item.category}</p>{item.resolution_notes && <p className="mt-2 text-sm text-slate-600">{item.resolution_notes}</p>}</div><Status value={item.status} /></div>)}</div>
            {!maintenance.length && <p className="p-8 text-center text-sm text-slate-500">You have not submitted any maintenance requests.</p>}
          </section>}
        </>
      )}
    </main>

    {showRepair && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
      <form onSubmit={submitRepair} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between"><div><h2 className="text-lg font-semibold">Report a maintenance issue</h2><p className="text-sm text-slate-500">The property manager will receive your request.</p></div><button type="button" onClick={() => setShowRepair(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div>
        <label className="block text-sm font-medium">Rented unit<select required value={repair.unit} onChange={(e) => setRepair({ ...repair, unit: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5"><option value="">Select your active unit</option>{home?.tenancies?.filter((item) => item.status === 'active').map((item) => <option key={item.id} value={item.unit_id || ''}>{item.property} — {item.unit}</option>)}</select></label>
        <label className="block text-sm font-medium">Issue title<input required maxLength={200} value={repair.title} onChange={(e) => setRepair({ ...repair, title: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5" placeholder="e.g. Leaking kitchen tap" /></label>
        <label className="block text-sm font-medium">Description<textarea rows={3} value={repair.description} onChange={(e) => setRepair({ ...repair, description: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5" placeholder="Add any helpful details…" /></label>
        <div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium">Category<select value={repair.category} onChange={(e) => setRepair({ ...repair, category: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5"><option value="other">Other</option><option value="plumbing">Plumbing</option><option value="electrical">Electrical</option><option value="structural">Structural</option><option value="appliances">Appliances</option></select></label><label className="text-sm font-medium">Priority<select value={repair.priority} onChange={(e) => setRepair({ ...repair, priority: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5"><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label></div>
        <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setShowRepair(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium">Cancel</button><button disabled={busy} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Sending…' : 'Submit request'}</button></div>
      </form>
    </div>}
  </div>;
}
