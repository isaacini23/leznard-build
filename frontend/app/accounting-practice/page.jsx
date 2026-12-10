'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '../../lib/api';
import {
  Activity, ArrowUpRight, Building2, CalendarClock, CheckCircle2, ChevronDown,
  CircleAlert, Copy, FileText, Loader2, LockKeyhole, Mail, Plus, RefreshCw,
  ShieldCheck, Users, X
} from 'lucide-react';

const PERMISSION_GROUPS = [
  { label: 'Accounting & reporting', items: [
    ['accounting.account.view', 'View chart of accounts'],
    ['accounting.account.manage', 'Manage chart of accounts'],
    ['accounting.journal.view', 'View journals'],
    ['accounting.journal.manage', 'Manage journals'],
    ['accounting.journal.post', 'Post journal entries'],
    ['accounting.ledger.view', 'View general ledger'],
    ['accounting.period.close', 'Close accounting periods'],
    ['reports.report.view', 'View financial reports'],
  ]},
  { label: 'Sales, purchases & payments', items: [
    ['sales.invoice.view', 'View sales invoices'],
    ['sales.invoice.manage', 'Manage sales invoices'],
    ['sales.invoice.post', 'Post sales invoices'],
    ['purchases.bill.view', 'View purchase bills'],
    ['purchases.bill.manage', 'Manage purchase bills'],
    ['purchases.bill.post', 'Post purchase bills'],
    ['payments.payment.view', 'View payments'],
    ['payments.payment.manage', 'Manage payments'],
    ['payments.payment.post', 'Post payments'],
  ]},
  { label: 'Banking', items: [
    ['banking.account.view', 'View bank accounts'],
    ['banking.account.manage', 'Manage bank accounts'],
    ['banking.transfer.manage', 'Manage transfers'],
    ['banking.statement.import', 'Import bank statements'],
    ['banking.reconciliation.view', 'View reconciliations'],
    ['banking.reconciliation.manage', 'Manage reconciliations'],
  ]},
  { label: 'Property & construction', items: [
    ['properties.property.view', 'View properties'],
    ['properties.lease.view', 'View leases and tenancies'],
    ['properties.document.view', 'View property documents'],
    ['properties.profitability.view', 'View property profitability'],
    ['properties.maintenance.view', 'View maintenance records'],
    ['construction.project.view', 'View construction projects'],
    ['construction.project.manage', 'Manage construction projects'],
    ['construction.site.view', 'View site records'],
    ['construction.diary.view', 'View site diaries'],
  ]},
  { label: 'Contacts & inventory', items: [
    ['contacts.contact.view', 'View contacts'],
    ['contacts.contact.manage', 'Manage contacts'],
    ['inventory.item.view', 'View inventory items'],
    ['inventory.stock.view', 'View stock levels'],
  ]},
];

const DEFAULT_PERMISSIONS = [
  'accounting.account.view', 'accounting.journal.view', 'accounting.ledger.view',
  'reports.report.view', 'contacts.contact.view', 'sales.invoice.view',
  'purchases.bill.view', 'payments.payment.view', 'banking.account.view'
];

const asArray = (value) => Array.isArray(value) ? value : value?.results || [];
const pretty = (value) => String(value || 'unknown').replaceAll('_', ' ');
const date = (value) => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

function StatePill({ value }) {
  const good = ['active', 'accepted'].includes(value);
  const bad = ['revoked', 'expired', 'declined'].includes(value);
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${good ? 'bg-emerald-50 text-emerald-700' : bad ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{pretty(value)}</span>;
}

function Empty({ title, description }) {
  return <div className="rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center">
    <FileText className="mx-auto text-slate-400" size={24} />
    <p className="mt-3 text-sm font-semibold text-slate-800">{title}</p>
    <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{description}</p>
  </div>;
}

export default function AccountingPracticePage() {
  const [organizations, setOrganizations] = useState([]);
  const [firm, setFirm] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [tab, setTab] = useState('clients');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [email, setEmail] = useState('');
  const [expires, setExpires] = useState('14');
  const [selectedPermissions, setSelectedPermissions] = useState(DEFAULT_PERMISSIONS);
  const [busy, setBusy] = useState(false);
  const [newToken, setNewToken] = useState('');
  const [newInviteEmail, setNewInviteEmail] = useState('');

  const firms = useMemo(() => organizations.filter((org) => org.business_type === 'accounting_firm'), [organizations]);

  const loadFirm = useCallback(async (organization) => {
    if (!organization) return;
    setRefreshing(true);
    setError('');
    setFirm(organization);
    window.sessionStorage.setItem('leznard:accountingFirmOrganizationId', String(organization.id));
    try {
      const me = await apiRequest('/me/', { organizationId: organization.id });
      setPermissions(me.permissions || []);
      try {
        const rows = await apiRequest('/accountant-invitations/list/', { organizationId: organization.id });
        setInvitations(asArray(rows));
      } catch (err) {
        setInvitations([]);
        setError(err.message || 'Your firm role cannot view client invitations.');
      }
    } catch (err) {
      setPermissions([]);
      setInvitations([]);
      setError(err.message || 'Unable to load the accounting practice workspace.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      setLoading(true);
      setError('');
      try {
        const me = await apiRequest('/me/');
        const memberships = me.organizations || [];
        if (cancelled) return;
        setOrganizations(memberships);
        const firmMemberships = memberships.filter((org) => org.business_type === 'accounting_firm');
        if (!firmMemberships.length) {
          setFirm(null);
          setLoading(false);
          return;
        }
        const savedId = window.sessionStorage.getItem('leznard:accountingFirmOrganizationId');
        const selected = firmMemberships.find((org) => String(org.id) === savedId) || firmMemberships[0];
        await loadFirm(selected);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Please sign in to access your accounting practice.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => { cancelled = true; };
  }, [loadFirm]);

  const canInvite = permissions.includes('access.user.invite') || permissions.includes('*');
  const pending = invitations.filter((item) => item.status === 'pending');
  const accepted = invitations.filter((item) => item.accepted_organization_id);

  const togglePermission = (code) => {
    setSelectedPermissions((current) => current.includes(code)
      ? current.filter((item) => item !== code)
      : [...current, code]);
  };

  const createInvitation = async (event) => {
    event.preventDefault();
    if (!firm) return;
    setBusy(true);
    setError('');
    setNotice('');
    setNewToken('');
    try {
      const result = await apiRequest('/accountant-invitations/', {
        method: 'POST',
        organizationId: firm.id,
        body: { email: email.trim(), requested_permissions: selectedPermissions, expires_in_days: Number(expires) }
      });
      setNewToken(result.token || '');
      setNewInviteEmail(result.email || email.trim());
      setEmail('');
      setShowInvite(false);
      await loadFirm(firm);
      setNotice('Invitation created. Copy its one-time token and share it securely with the client owner.');
    } catch (err) {
      setError(err.message || 'Unable to create invitation.');
    } finally {
      setBusy(false);
    }
  };

  const revokeInvitation = async (item) => {
    if (!firm || !window.confirm(`Revoke the invitation for ${item.email}?`)) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/accountant-invitations/${item.id}/revoke/`, { method: 'POST', organizationId: firm.id });
      await loadFirm(firm);
      setNotice(`Invitation for ${item.email} was revoked.`);
    } catch (err) {
      setError(err.message || 'Unable to revoke invitation.');
    } finally {
      setBusy(false);
    }
  };

  const copyToken = async () => {
    try {
      await navigator.clipboard.writeText(newToken);
      setNotice('Invitation token copied.');
    } catch {
      setError('Clipboard access was blocked. Select and copy the token manually.');
    }
  };

  const nav = [
    { id: 'clients', label: 'Client directory', icon: Building2 },
    { id: 'invitations', label: 'Invitations & access', icon: Mail },
    { id: 'queue', label: 'Review queue', icon: Activity },
    { id: 'team', label: 'Practice team', icon: Users },
  ];

  return <main className="min-h-screen bg-[#f7f7fb] text-slate-900">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-700 text-white"><Building2 size={20} /></span>
          <span><span className="block text-lg font-bold tracking-tight">LEZNARD</span><span className="block text-xs text-slate-500">Accounting practice workspace</span></span>
        </Link>
        <div className="flex items-center gap-2">
          {firms.length > 1 && <select aria-label="Select accounting firm" value={firm?.id || ''} onChange={(e) => loadFirm(firms.find((item) => item.id === e.target.value))} className="max-w-[230px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">{firms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}
          <button onClick={() => firm && loadFirm(firm)} disabled={refreshing || !firm} className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 disabled:opacity-50" aria-label="Refresh"><RefreshCw size={17} className={refreshing ? 'animate-spin' : ''} /></button>
          <Link href="/" className="rounded-xl bg-slate-900 px-3 py-2.5 text-sm font-medium text-white">Main workspace</Link>
        </div>
      </div>
    </header>

    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {error && <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><CircleAlert size={18} className="mt-0.5 shrink-0" />{error}</div>}
      {notice && <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 size={18} />{notice}</div>}
      {loading ? <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-slate-500"><Loader2 className="animate-spin" />Loading practice workspace…</div> :
      !firm ? <div className="mx-auto mt-10 max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <LockKeyhole className="mx-auto text-violet-700" size={30} />
        <h1 className="mt-4 text-xl font-semibold">No accounting firm workspace found</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Sign in with an account that belongs to an organization registered as an Accounting Firm. This workspace does not create a sample firm or display sample clients.</p>
        <Link href="/" className="mt-5 inline-flex rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white">Return to Leznard</Link>
      </div> : <>
        <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div><p className="text-sm font-semibold text-violet-700">Firm workspace</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">{firm.name}</h1><p className="mt-2 text-sm text-slate-500">Manage approved client relationships without combining client ledgers.</p></div>
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"><ShieldCheck size={16} />Client data remains in each client organization</div>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Accepted clients', accepted.length, Building2],
            ['Pending invitations', pending.length, CalendarClock],
            ['Active client grants', invitations.filter((item) => item.grant?.status === 'active').length, ShieldCheck],
            ['Your firm permissions', permissions.length, LockKeyhole],
          ].map(([label, value, Icon]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between text-sm text-slate-500"><span>{label}</span><Icon size={18} className="text-violet-700" /></div><p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-slate-500">From your current firm workspace</p></div>)}
        </div>

        <nav className="mb-5 flex gap-2 overflow-x-auto pb-1">{nav.map(({id,label,icon:Icon}) => <button key={id} onClick={() => setTab(id)} className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium ${tab===id?'bg-violet-700 text-white':'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}><Icon size={16}/>{label}</button>)}</nav>

        {tab === 'clients' && <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 p-5"><div><h2 className="font-semibold">Client directory</h2><p className="mt-1 text-sm text-slate-500">Only client companies linked through invitations accepted by their owners.</p></div><span className="text-xs text-slate-500">{accepted.length} accepted</span></div>
          {!accepted.length ? <div className="p-5"><Empty title="No accepted client relationships yet" description="When a client owner accepts an invitation and grants access, that company will appear here." /></div> :
          <div className="divide-y divide-slate-100">{accepted.map((item) => <div key={item.id} className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
            <div><p className="font-semibold">{item.accepted_organization_name || 'Client organization'}</p><p className="mt-1 text-xs capitalize text-slate-500">{pretty(item.accepted_organization_business_type)} · {item.email}</p><p className="mt-2 text-xs text-slate-500">Accepted {date(item.accepted_at)}</p></div>
            <div className="flex flex-wrap items-center gap-2"><StatePill value={item.grant?.status || item.status} /><span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{item.grant?.permissions?.length || 0} approved permissions</span></div>
          </div>)}</div>}
        </section>}

        {tab === 'invitations' && <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center"><div><h2 className="font-semibold">Invitations & access</h2><p className="mt-1 text-sm text-slate-500">Invite client owners to authorize your firm to work with their company.</p></div><button disabled={!canInvite} onClick={() => setShowInvite(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16}/>Invite a client</button></div>
          {!canInvite && <p className="m-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Your current firm role does not include permission to invite clients.</p>}
          {!invitations.length ? <div className="p-5"><Empty title="No invitations yet" description="Create an invitation to start an owner-approved client relationship." /></div> :
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Client email</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Expires</th><th className="px-5 py-3">Client organization</th><th className="px-5 py-3">Access grant</th><th className="px-5 py-3"></th></tr></thead><tbody className="divide-y divide-slate-100">{invitations.map((item)=><tr key={item.id}><td className="px-5 py-3 font-medium">{item.email}</td><td className="px-5 py-3"><StatePill value={item.status}/></td><td className="px-5 py-3 whitespace-nowrap">{date(item.expires_at)}</td><td className="px-5 py-3">{item.accepted_organization_name || '—'}</td><td className="px-5 py-3">{item.grant ? <StatePill value={item.grant.status}/> : '—'}</td><td className="px-5 py-3">{item.status === 'pending' && canInvite && <button disabled={busy} onClick={()=>revokeInvitation(item)} className="text-xs font-semibold text-rose-700 hover:underline">Revoke</button>}</td></tr>)}</tbody></table></div>}
        </section>}

        {(tab === 'queue' || tab === 'team') && <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3"><Activity className="mt-0.5 text-violet-700" size={20}/><div><h2 className="font-semibold">{tab === 'queue' ? 'Review & reconciliation queue' : 'Practice team & assignments'}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{tab === 'queue' ? 'The current backend does not yet expose a firm-level review queue across client organizations. No sample tasks or financial figures are shown here.' : 'Staff membership, client assignment and workload endpoints are not yet available for the practice workspace. This section will become active when those APIs are implemented.'}</p><span className="mt-3 inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">Backend integration planned</span></div></div>
        </section>}
      </>}
    </div>

    {showInvite && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/40 p-4">
      <form onSubmit={createInvitation} className="my-6 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Invite a client company</h2><p className="mt-1 text-sm text-slate-500">The client owner must accept and approve the requested permissions.</p></div><button type="button" onClick={()=>setShowInvite(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18}/></button></div>
        <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_150px]"><label className="text-sm font-medium">Client owner's email<input required type="email" value={email} onChange={(e)=>setEmail(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal" placeholder="owner@company.com"/></label><label className="text-sm font-medium">Expires in<select value={expires} onChange={(e)=>setExpires(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal"><option value="7">7 days</option><option value="14">14 days</option><option value="21">21 days</option><option value="30">30 days</option></select></label></div>
        <div className="mt-5 space-y-4">{PERMISSION_GROUPS.map((group)=><div key={group.label}><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.label}</h3><div className="grid gap-2 sm:grid-cols-2">{group.items.map(([code,label])=><label key={code} className="flex items-start gap-2 rounded-lg border border-slate-200 p-2.5 text-sm"><input type="checkbox" checked={selectedPermissions.includes(code)} onChange={()=>togglePermission(code)} className="mt-0.5 accent-violet-700"/><span><span className="block font-medium text-slate-800">{label}</span><span className="block text-[11px] text-slate-400">{code}</span></span></label>)}</div></div>)}</div>
        <div className="mt-6 flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center"><p className="max-w-md text-xs leading-5 text-slate-500">Access is not active until the client owner accepts the invitation and approves permissions. Administrative role and invitation permissions cannot be granted through this flow.</p><div className="flex justify-end gap-2"><button type="button" onClick={()=>setShowInvite(false)} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium">Cancel</button><button disabled={busy || !selectedPermissions.length || !canInvite} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Creating…' : 'Create invitation'}</button></div></div>
      </form>
    </div>}

    {newToken && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"><div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl"><div className="flex items-center gap-2 text-emerald-700"><CheckCircle2 size={20}/><h2 className="font-semibold">Invitation created</h2></div><p className="mt-2 text-sm text-slate-600">Share this one-time invitation token with {newInviteEmail}. It is shown only now; the API stores only its hash.</p><textarea readOnly value={newToken} rows={3} className="mt-4 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm"/><div className="mt-3 flex justify-end gap-2"><button onClick={copyToken} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold"><Copy size={16}/>Copy token</button><button onClick={()=>setNewToken('')} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white">Done</button></div></div></div>}
  </main>;
}
