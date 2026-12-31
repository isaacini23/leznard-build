'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { rowsFrom } from '../../utils/workspace-module';
import { RefreshCw, Plus, X, Receipt } from 'lucide-react';

const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const label = 'mb-1 block text-xs font-semibold text-slate-600';
const today = () => new Date().toISOString().slice(0, 10);
const emptyLease = { unit: '', tenant: '', start_date: today(), end_date: '', rent_amount: '', rent_frequency: 'annual', deposit_amount: '0', notes: '' };
const emptySchedule = { revenue_account: '', next_invoice_date: today(), due_days: '7', late_fee_percent: '0', late_fee_flat: '0', late_fee_grace_days: '0', is_active: true };
const money = (value, currency = 'NGN') => {
  const amount = Number(value || 0);
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number.isFinite(amount) ? amount : 0);
};
const errorText = (error) => error?.message || 'The request could not be completed.';
function Field({ title, value, onChange, type = 'text', required = false, children }) {
  return <label className="block"><span className={label}>{title}</span>{children || <input className={input} type={type} value={value ?? ''} onChange={onChange} required={required} />}</label>;
}
function Panel({ title, description, action, children }) {
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4"><div><h2 className="text-sm font-semibold text-slate-900">{title}</h2>{description && <p className="mt-1 text-xs text-slate-500">{description}</p>}</div>{action}</div>{children}</section>;
}
function Status({ value }) {
  const tone = value === 'active' || value === 'paid' ? 'bg-emerald-50 text-emerald-700' : value === 'overdue' || value === 'ended' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700';
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${tone}`}>{String(value || 'unknown').replaceAll('_', ' ')}</span>;
}

export default function RealEstateWorkflows({ organizationId, moduleId, title, permissions = [] }) {
  const canManageLease = permissions.includes('*') || permissions.includes('properties.lease.manage');
  const canRecordPayment = permissions.includes('*') || permissions.includes('properties.payment.record');
  const canViewLease = permissions.includes('*') || permissions.includes('properties.lease.view');
  const [tenancies, setTenancies] = useState([]);
  const [units, setUnits] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [contactLoadError, setContactLoadError] = useState('');
  const [unitLoadError, setUnitLoadError] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [charges, setCharges] = useState([]);
  const [rentOwed, setRentOwed] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [form, setForm] = useState(emptyLease);
  const [scheduleForm, setScheduleForm] = useState(emptySchedule);
  const [editing, setEditing] = useState(false);
  const [leaseOpen, setLeaseOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [actionOpen, setActionOpen] = useState('');
  const [actionForm, setActionForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);

  const loadTenancies = useCallback(async () => {
    const response = await apiRequest('/tenancies/', { organizationId });
    setTenancies(rowsFrom(response));
  }, [organizationId]);

  const loadDetail = useCallback(async (tenancy) => {
    if (!tenancy?.id) return;
    setSelected(tenancy);
    const [scheduleResult, chargeResult] = await Promise.allSettled([
      apiRequest(`/tenancies/${tenancy.id}/rent-schedule/`, { organizationId }),
      apiRequest(`/tenancies/${tenancy.id}/rent-charges/`, { organizationId })
    ]);
    setSchedule(scheduleResult.status === 'fulfilled' ? scheduleResult.value : null);
    setCharges(chargeResult.status === 'fulfilled' ? rowsFrom(chargeResult.value) : []);
    if (scheduleResult.status === 'fulfilled') {
      setScheduleForm({ ...emptySchedule, ...scheduleResult.value, revenue_account: scheduleResult.value.revenue_account || '' });
    } else setScheduleForm(emptySchedule);
  }, [organizationId]);

  useEffect(() => {
    if (!organizationId) return;
    let active = true;
    async function load() {
      setLoading(true); setError('');
      try {
        if (!canViewLease) throw new Error('Your role does not have permission to view tenancy records.');
        const [leaseResult, unitResult, contactResult, accountResult] = await Promise.allSettled([
          apiRequest('/tenancies/', { organizationId }),
          apiRequest('/units/?available=1', { organizationId }),
          apiRequest('/contacts/?role=tenant&is_active=true', { organizationId }),
          apiRequest('/accounts/?active=true', { organizationId })
        ]);
        if (!active) return;
        if (leaseResult.status === 'rejected') throw leaseResult.reason;
        setTenancies(rowsFrom(leaseResult.value));
        setUnits(unitResult.status === 'fulfilled' ? rowsFrom(unitResult.value) : []);
        setUnitLoadError(unitResult.status === 'rejected' ? errorText(unitResult.reason) : '');
        setContacts(contactResult.status === 'fulfilled' ? rowsFrom(contactResult.value) : []);
        setContactLoadError(contactResult.status === 'rejected' ? errorText(contactResult.reason) : '');
        const accountRows = accountResult.status === 'fulfilled'
          ? (Array.isArray(accountResult.value) ? accountResult.value : rowsFrom(accountResult.value))
          : [];
        setAccounts(accountRows.filter(a => ['bank','cash'].includes(a.account_type) || a.category === 'income'));
        if (moduleId === 'rent_mgmt') {
          const [owed, dueReminders] = await Promise.all([
            apiRequest('/reports/rent-owed/', { organizationId }),
            apiRequest('/reports/rent-reminders/', { organizationId })
          ]);
          if (!active) return;
          setRentOwed(rowsFrom(owed));
          setReminders(rowsFrom(dueReminders));
        }
      } catch (e) { if (active) setError(errorText(e)); }
      finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, [organizationId, moduleId, canViewLease, refresh]);

  const currency = selected?.currency || 'NGN';
  const activeCount = useMemo(() => tenancies.filter(t => t.status === 'active').length, [tenancies]);
  const vacantCount = units.length;

  async function refreshAll() {
    setRefresh(v => v + 1);
    if (selected) await loadDetail(selected);
  }

  function openNewLease() {
    setForm(emptyLease); setEditing(false); setLeaseOpen(true); setError(''); setNotice('');
  }
  function openEditLease(lease) {
    setSelected(lease);
    setForm({ ...emptyLease, ...lease, end_date: lease.end_date || '', notes: lease.notes || '' });
    setEditing(true); setLeaseOpen(true); setError('');
  }
  async function saveLease(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const payload = { ...form, end_date: form.end_date || null, rent_amount: String(form.rent_amount), deposit_amount: String(form.deposit_amount || '0') };
      const saved = await apiRequest(editing ? `/tenancies/${selected.id}/` : '/tenancies/', { method: editing ? 'PATCH' : 'POST', body: payload, organizationId });
      setLeaseOpen(false); setNotice(editing ? 'Draft tenancy updated.' : 'Tenancy draft created.');
      await loadTenancies();
      if (saved?.id) await loadDetail(saved);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }
  async function runTenancyAction(action) {
    setBusy(true); setError('');
    try {
      const result = await apiRequest(`/tenancies/${selected.id}/${action}/`, { method: 'POST', body: action === 'end' ? { end_date: actionForm.end_date || today(), reason: actionForm.reason || '', bill_final_rent: Boolean(actionForm.bill_final_rent) } : action === 'renew' ? actionForm : {}, organizationId });
      setActionOpen(''); setNotice(action === 'activate' ? 'Tenancy activated.' : action === 'end' ? 'Tenancy ended.' : 'Renewal tenancy created.');
      await loadTenancies(); await loadDetail(result);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }
  async function saveSchedule(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const payload = { ...scheduleForm, due_days: Number(scheduleForm.due_days || 0), late_fee_percent: String(scheduleForm.late_fee_percent || '0'), late_fee_flat: String(scheduleForm.late_fee_flat || '0'), late_fee_grace_days: Number(scheduleForm.late_fee_grace_days || 0), is_active: Boolean(scheduleForm.is_active) };
      const result = await apiRequest(`/tenancies/${selected.id}/rent-schedule/`, { method: schedule ? 'PATCH' : 'POST', body: payload, organizationId });
      setSchedule(result); setScheduleOpen(false); setNotice('Rent schedule saved.');
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }
  async function generateRent(scheduleId) {
    setBusy(true); setError('');
    try {
      await apiRequest(`/rent-schedules/${scheduleId}/generate/`, { method: 'POST', body: { post: false }, organizationId });
      setNotice('Draft rent invoice generated. Review it before recording a payment; the rent payment action posts it automatically if it is still a draft.');
      await loadDetail(selected);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }
  async function payCharge(charge) {
    setBusy(true); setError('');
    try {
      await apiRequest(`/rent-charges/${charge.id}/pay/`, { method: 'POST', body: { account: actionForm.account, amount: actionForm.amount || '', payment_date: actionForm.payment_date || today(), method: actionForm.method || 'bank_transfer', reference: actionForm.reference || '' }, organizationId });
      setActionOpen(''); setNotice('Rent payment recorded and allocated to the rent invoice.');
      await loadDetail(selected);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }
  async function generateDue() {
    setBusy(true); setError('');
    try {
      const result = await apiRequest('/rent-schedules/generate-due/', { method: 'POST', body: { post: false }, organizationId });
      setNotice(`Generated ${result.generated || 0} draft rent invoice(s). ${(result.skipped || []).length} schedule(s) need attention.`);
      await refreshAll();
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500">Loading real-estate records…</div>;

  if (moduleId === 'tenancies') {
    return <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-semibold text-slate-900">{title || 'Tenants & Tenancies'}</h1><p className="mt-1 text-xs text-slate-500">Manage leases, occupancy, renewals and tenancy history for this company.</p></div><div className="flex gap-2"><button onClick={refreshAll} className="rounded-lg border px-3 py-2 text-xs"><RefreshCw size={14} className="mr-1 inline"/> Refresh</button>{canManageLease && <button onClick={openNewLease} className="rounded-lg bg-purple-700 px-3 py-2 text-xs font-semibold text-white"><Plus size={14} className="mr-1 inline"/> New tenancy</button>}</div></div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
      <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Total tenancy records</p><p className="mt-1 text-2xl font-semibold">{tenancies.length}</p></div><div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Active tenancies</p><p className="mt-1 text-2xl font-semibold">{activeCount}</p></div><div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Vacant units available</p><p className="mt-1 text-2xl font-semibold">{vacantCount}</p></div></div>
      <Panel title="Tenancy register" description="Select a tenancy to manage its lease and rent lifecycle.">{tenancies.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr>{['Tenant','Unit','Start','End','Rent','Frequency','Status',''].map(v=><th key={v} className="px-4 py-3">{v}</th>)}</tr></thead><tbody className="divide-y">{tenancies.map(t=><tr key={t.id} className="hover:bg-slate-50"><td className="px-4 py-3 font-semibold">{t.tenant_name || t.tenant}</td><td className="px-4 py-3">{units.find(u=>u.id===t.unit)?.label || t.unit}</td><td className="px-4 py-3">{t.start_date}</td><td className="px-4 py-3">{t.end_date || 'Open-ended'}</td><td className="px-4 py-3">{money(t.rent_amount)}</td><td className="px-4 py-3 capitalize">{t.rent_frequency}</td><td className="px-4 py-3"><Status value={t.status}/></td><td className="px-4 py-3"><button onClick={()=>loadDetail(t)} className="font-semibold text-purple-700 hover:underline">Manage</button></td></tr>)}</tbody></table></div> : <div className="p-10 text-center text-sm text-slate-500">No tenancy records yet. Create a draft to get started.</div>}</Panel>
      {selected && <Panel title={`Tenancy details · ${selected.tenant_name || selected.tenant}`} description={`Unit ${units.find(u=>u.id===selected.unit)?.label || selected.unit} · ${selected.status}`}><div className="flex flex-wrap gap-2 p-4"><Status value={selected.status}/>{canManageLease && selected.status==='draft' && <button disabled={busy} onClick={()=>runTenancyAction('activate')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Activate tenancy</button>}{canManageLease && selected.status==='active' && <><button onClick={()=>{setActionForm({end_date:today(),reason:'',bill_final_rent:true});setActionOpen('end');}} className="rounded-lg border px-3 py-2 text-xs">End tenancy</button><button onClick={()=>{setActionForm({start_date:'',end_date:'',rent_amount:selected.rent_amount,rent_frequency:selected.rent_frequency,deposit_amount:selected.deposit_amount,notes:''});setActionOpen('renew');}} className="rounded-lg border px-3 py-2 text-xs">Renew lease</button></>}</div><div className="grid gap-3 border-t p-4 sm:grid-cols-4">{[['Rent',money(selected.rent_amount)],['Deposit',money(selected.deposit_amount)],['Start date',selected.start_date],['End date',selected.end_date||'Open-ended']].map(([k,v])=><div key={k}><p className="text-[11px] text-slate-500">{k}</p><p className="mt-1 text-sm font-semibold">{v}</p></div>)}</div>
        {selected.status==='active' && <div className="border-t p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">Recurring rent schedule</h3><p className="mt-1 text-xs text-slate-500">Configure the billing date and income account for recurring rent invoices.</p></div>{canManageLease && <button onClick={()=>setScheduleOpen(true)} className="rounded-lg border px-3 py-2 text-xs">{schedule?'Edit schedule':'Set up schedule'}</button>}</div>{schedule ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3"><div><p className="text-sm font-medium">Next invoice: {schedule.next_invoice_date}</p><p className="mt-1 text-xs text-slate-500">Due in {schedule.due_days} days · {schedule.is_active?'Active':'Paused'}</p></div><div className="flex gap-2"><Status value={schedule.is_active?'active':'inactive'}/>{canManageLease && schedule.is_active && <button disabled={busy} onClick={()=>generateRent(schedule.id)} className="rounded-lg bg-purple-700 px-3 py-2 text-xs font-semibold text-white">Generate next invoice</button>}</div></div> : <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">No rent schedule configured.</p>}</div>}
        <div className="border-t p-4"><h3 className="mb-3 text-sm font-semibold">Rent invoices and collections</h3>{charges.length ? <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead className="bg-slate-50"><tr>{['Period','Invoice','Total','Paid','Outstanding','Status',''].map(v=><th key={v} className="px-3 py-2">{v}</th>)}</tr></thead><tbody className="divide-y">{charges.map(c=><tr key={c.id}><td className="px-3 py-3">{c.period_start} – {c.period_end}</td><td className="px-3 py-3">{c.invoice_number || c.invoice_id}</td><td className="px-3 py-3">{money(c.total)}</td><td className="px-3 py-3">{money(c.amount_paid)}</td><td className="px-3 py-3 font-semibold">{money(c.amount_due)}</td><td className="px-3 py-3"><Status value={c.status}/></td><td className="px-3 py-3">{canRecordPayment && Number(c.amount_due)>0 && <button onClick={()=>{setActionForm({account:'',amount:c.amount_due,payment_date:today(),method:'bank_transfer',reference:''});setActionOpen('pay:'+c.id);}} className="font-semibold text-purple-700">Record payment</button>}</td></tr>)}</tbody></table></div> : <p className="rounded-lg bg-slate-50 p-4 text-xs text-slate-500">No rent invoices have been generated for this tenancy.</p>}</div>
      </Panel>}
      {leaseOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"><form onSubmit={saveLease} className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-xl bg-white p-5 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-base font-semibold">{editing?'Edit draft tenancy':'Create tenancy'}</h2><button type="button" onClick={()=>setLeaseOpen(false)}><X size={18}/></button></div><div className="grid gap-3 sm:grid-cols-2"><Field title="Available unit" value={form.unit} required onChange={e=>setForm({...form,unit:e.target.value})}><select className={input} required value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})}><option value="">Choose a vacant unit</option>{units.map(u=><option key={u.id} value={u.id}>{u.property_name || 'Property'} · {u.label}{u.property_owners?.length ? ` · Owner: ${u.property_owners.map(owner => owner.name).join(', ')}` : ' · Owner not recorded'}</option>)}</select></Field><Field title="Tenant contact" value={form.tenant} required onChange={e=>setForm({...form,tenant:e.target.value})}><select className={input} required value={form.tenant} onChange={e=>setForm({...form,tenant:e.target.value})}><option value="">Choose tenant contact</option>{contacts.map(c=><option key={c.id} value={c.id}>{c.display_name}{c.phone ? ` · ${c.phone}` : ''}{c.email ? ` · ${c.email}` : ''}</option>)}</select></Field>
          {unitLoadError && <p className="sm:col-span-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-700">Available units could not be loaded: {unitLoadError}</p>}
          {!unitLoadError && units.length === 0 && <p className="sm:col-span-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">No vacant units are available. Check that the property is active and the unit is marked vacant.</p>}
          {contactLoadError && <p className="sm:col-span-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-700">Tenant contacts could not be loaded: {contactLoadError}. Your account needs contact-view access in this organization.</p>}
          {!contactLoadError && contacts.length === 0 && <p className="sm:col-span-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">No active contacts with the Tenant role were found. Add a contact under Contacts and assign it the Tenant role before creating this tenancy.</p>}
          <Field title="Lease start" type="date" required value={form.start_date} onChange={e=>setForm({...form,start_date:e.target.value})}/><Field title="Lease end (optional)" type="date" value={form.end_date} onChange={e=>setForm({...form,end_date:e.target.value})}/><Field title="Rent amount" type="number" required value={form.rent_amount} onChange={e=>setForm({...form,rent_amount:e.target.value})}/><Field title="Rent frequency" value={form.rent_frequency} onChange={e=>setForm({...form,rent_frequency:e.target.value})}><select className={input} value={form.rent_frequency} onChange={e=>setForm({...form,rent_frequency:e.target.value})}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="biannual">Every six months</option><option value="annual">Annual</option></select></Field><Field title="Security deposit" type="number" value={form.deposit_amount} onChange={e=>setForm({...form,deposit_amount:e.target.value})}/><Field title="Notes" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></div><div className="flex justify-end gap-2"><button type="button" onClick={()=>setLeaseOpen(false)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button><button disabled={busy} className="rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white">{busy?'Saving…':'Save draft'}</button></div></form></div>}
      {scheduleOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"><form onSubmit={saveSchedule} className="w-full max-w-xl space-y-4 rounded-xl bg-white p-5 shadow-xl"><div className="flex items-center justify-between"><h2 className="font-semibold">Rent schedule</h2><button type="button" onClick={()=>setScheduleOpen(false)}><X size={18}/></button></div><div className="grid gap-3 sm:grid-cols-2"><Field title="Income account" value={scheduleForm.revenue_account} required onChange={e=>setScheduleForm({...scheduleForm,revenue_account:e.target.value})}><select required className={input} value={scheduleForm.revenue_account} onChange={e=>setScheduleForm({...scheduleForm,revenue_account:e.target.value})}><option value="">Select income account</option>{accounts.filter(a=>a.category==='income').map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></Field><Field title="Next invoice date" type="date" required value={scheduleForm.next_invoice_date} onChange={e=>setScheduleForm({...scheduleForm,next_invoice_date:e.target.value})}/><Field title="Payment due days" type="number" value={scheduleForm.due_days} onChange={e=>setScheduleForm({...scheduleForm,due_days:e.target.value})}/><Field title="Late fee (%)" type="number" value={scheduleForm.late_fee_percent} onChange={e=>setScheduleForm({...scheduleForm,late_fee_percent:e.target.value})}/><Field title="Flat late fee" type="number" value={scheduleForm.late_fee_flat} onChange={e=>setScheduleForm({...scheduleForm,late_fee_flat:e.target.value})}/><Field title="Grace days" type="number" value={scheduleForm.late_fee_grace_days} onChange={e=>setScheduleForm({...scheduleForm,late_fee_grace_days:e.target.value})}/></div><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(scheduleForm.is_active)} onChange={e=>setScheduleForm({...scheduleForm,is_active:e.target.checked})}/> Schedule active</label><div className="flex justify-end gap-2"><button type="button" onClick={()=>setScheduleOpen(false)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button><button disabled={busy} className="rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white">Save schedule</button></div></form></div>}
      {actionOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"><div className="w-full max-w-lg space-y-4 rounded-xl bg-white p-5 shadow-xl"><div className="flex items-center justify-between"><h2 className="font-semibold">{actionOpen==='end'?'End tenancy':actionOpen==='renew'?'Renew tenancy':'Record rent payment'}</h2><button onClick={()=>setActionOpen('')}><X size={18}/></button></div>{actionOpen==='end'?<><Field title="End date" type="date" value={actionForm.end_date} onChange={e=>setActionForm({...actionForm,end_date:e.target.value})}/><Field title="Reason" value={actionForm.reason} onChange={e=>setActionForm({...actionForm,reason:e.target.value})}/><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(actionForm.bill_final_rent)} onChange={e=>setActionForm({...actionForm,bill_final_rent:e.target.checked})}/> Generate final rent invoice where applicable</label><button disabled={busy} onClick={()=>runTenancyAction('end')} className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white">Confirm end tenancy</button></>:actionOpen==='renew'?<><div className="grid gap-3 sm:grid-cols-2"><Field title="New start date" type="date" value={actionForm.start_date} onChange={e=>setActionForm({...actionForm,start_date:e.target.value})}/><Field title="New end date (optional)" type="date" value={actionForm.end_date} onChange={e=>setActionForm({...actionForm,end_date:e.target.value})}/><Field title="New rent" type="number" value={actionForm.rent_amount} onChange={e=>setActionForm({...actionForm,rent_amount:e.target.value})}/><Field title="Deposit" type="number" value={actionForm.deposit_amount} onChange={e=>setActionForm({...actionForm,deposit_amount:e.target.value})}/><Field title="Frequency" value={actionForm.rent_frequency} onChange={e=>setActionForm({...actionForm,rent_frequency:e.target.value})}><select className={input} value={actionForm.rent_frequency} onChange={e=>setActionForm({...actionForm,rent_frequency:e.target.value})}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="biannual">Every six months</option><option value="annual">Annual</option></select></Field></div><button disabled={busy||!actionForm.start_date} onClick={()=>runTenancyAction('renew')} className="rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white">Create renewal</button></>:<><Field title="Receiving bank / cash account" value={actionForm.account} onChange={e=>setActionForm({...actionForm,account:e.target.value})}><select required className={input} value={actionForm.account} onChange={e=>setActionForm({...actionForm,account:e.target.value})}><option value="">Select account</option>{accounts.filter(a=>['bank','cash'].includes(a.account_type)).map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></Field><Field title="Amount (leave blank to pay full balance)" type="number" value={actionForm.amount} onChange={e=>setActionForm({...actionForm,amount:e.target.value})}/><Field title="Payment date" type="date" value={actionForm.payment_date} onChange={e=>setActionForm({...actionForm,payment_date:e.target.value})}/><Field title="Reference" value={actionForm.reference} onChange={e=>setActionForm({...actionForm,reference:e.target.value})}/><button disabled={busy||!actionForm.account} onClick={()=>payCharge(charges.find(c=>actionOpen===`pay:${c.id}`))} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white">Record payment</button></>}</div></div>}
    </div>;
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-semibold text-slate-900">{title || 'Rent Management'}</h1><p className="mt-1 text-xs text-slate-500">Live rent receivables, reminders and recurring invoice generation.</p></div><div className="flex gap-2"><button onClick={refreshAll} className="rounded-lg border px-3 py-2 text-xs"><RefreshCw size={14} className="mr-1 inline"/> Refresh</button>{canManageLease && <button disabled={busy} onClick={generateDue} className="rounded-lg bg-purple-700 px-3 py-2 text-xs font-semibold text-white"><Receipt size={14} className="mr-1 inline"/> Generate due rent</button>}</div></div>
    {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Tenancy records</p><p className="mt-1 text-2xl font-semibold">{tenancies.length}</p></div><div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Active tenancies</p><p className="mt-1 text-2xl font-semibold">{activeCount}</p></div><div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Rent reminders</p><p className="mt-1 text-2xl font-semibold">{reminders.length}</p></div></div>
    <Panel title="Rent receivables" description="Outstanding balances calculated from the rent ledger.">{rentOwed.length ? <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-xs"><thead className="bg-slate-50"><tr>{Object.keys(rentOwed[0]).slice(0,7).map(k=><th key={k} className="px-4 py-3 capitalize">{k.replaceAll('_',' ')}</th>)}</tr></thead><tbody className="divide-y">{rentOwed.map((row,i)=><tr key={row.id||i}>{Object.keys(rentOwed[0]).slice(0,7).map(k=><td key={k} className="px-4 py-3">{typeof row[k]==='object'?JSON.stringify(row[k]):String(row[k]??'—')}</td>)}</tr>)}</tbody></table></div>:<p className="p-8 text-center text-xs text-slate-500">No rent receivables returned for this company.</p>}</Panel>
    <Panel title="Upcoming and overdue reminders" description="Reminder data from the tenant-space rent reminder endpoint.">{reminders.length ? <div className="divide-y">{reminders.map((r,i)=><div key={r.id||i} className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"><div><p className="font-semibold">{r.tenant_name||r.tenant||r.contact_name||'Tenant'}</p><p className="mt-1 text-slate-500">{r.unit_label||r.unit||r.property_name||'Rent reminder'}</p></div><div className="flex items-center gap-3"><span>{r.due_date||r.next_invoice_date||''}</span><Status value={r.status||'upcoming'}/></div></div>)}</div>:<p className="p-8 text-center text-xs text-slate-500">No rent reminders at this time.</p>}</Panel>
    <Panel title="Active rent schedules" description="Use the Tenants & Tenancies module to configure individual schedules and review each invoice."><div className="divide-y">{tenancies.filter(t=>t.status==='active').map(t=><div key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"><div><p className="font-semibold">{t.tenant_name||t.tenant}</p><p className="mt-1 text-slate-500">Rent {money(t.rent_amount)} · {t.rent_frequency}</p></div><span className="text-[11px] text-slate-400">Manage in Tenants & Tenancies</span></div>)}{!tenancies.some(t=>t.status==='active')&&<p className="p-4 text-xs text-slate-500">No active tenancies yet.</p>}</div></Panel>
  </div>;
}
