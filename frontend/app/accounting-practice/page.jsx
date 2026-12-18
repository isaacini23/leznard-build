'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '../../lib/api';
import { PERMISSION_GROUPS, DEFAULT_PERMISSIONS } from '../../config/accounting-practice';
import { asArray, pretty, date } from '../../utils/accounting-practice';
import { StatePill, Empty } from '../../components/accounting-practice/practice-ui';
import PracticeTeamPanel from '../../components/accounting-practice/practice-team-panel';
import FinancialReportPanel from '../../components/accounting-practice/financial-report-panel';
import {
  Activity, ArrowUpRight, Building2, CalendarClock, CheckCircle2, ChevronDown,
  CircleAlert, Copy, FileText, Loader2, LockKeyhole, Mail, Plus, RefreshCw,
  ShieldCheck, Users, X
} from 'lucide-react';

export default function AccountingPracticePage() {
  const [organizations, setOrganizations] = useState([]);
  const [firm, setFirm] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [team, setTeam] = useState([]);
  const [teamError, setTeamError] = useState('');
  const [assignments, setAssignments] = useState([]);
  const [practiceClients, setPracticeClients] = useState([]);
  const [reviewItems, setReviewItems] = useState([]);
  const [draftJournals, setDraftJournals] = useState([]);
  const [reviewAssignees, setReviewAssignees] = useState({});
  const [reviewNotes, setReviewNotes] = useState({});
  const [currentUserEmail, setCurrentUserEmail] = useState('');
  const [selectedLedgerAccountId, setSelectedLedgerAccountId] = useState('');
  const [ledgerData, setLedgerData] = useState(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState('');
  const [selectedClient, setSelectedClient] = useState(null);
  const [clientWorkspace, setClientWorkspace] = useState(null);
  const [clientLoading, setClientLoading] = useState(false);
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
  const today = new Date().toISOString().slice(0, 10);
  const [reportStart, setReportStart] = useState(`${today.slice(0, 4)}-01-01`);
  const [reportEnd, setReportEnd] = useState(today);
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
      const firmPermissions = me.permissions || [];
      setPermissions(firmPermissions);
      setCurrentUserEmail(me.email || '');
      const can = (code) => firmPermissions.includes('*') || firmPermissions.includes(code);
      const [inviteResult, assignmentResult, memberResult, reviewResult] = await Promise.allSettled([
        can('access.user.invite') ? apiRequest('/accountant-invitations/list/', { organizationId: organization.id }) : Promise.resolve([]),
        can('accounting_practice.assignment.view') || can('accounting_practice.assignment.manage') ? apiRequest('/accounting-practice/assignments/', { organizationId: organization.id }) : Promise.resolve([]),
        can('access.role.manage') ? apiRequest('/organization-members/', { organizationId: organization.id }) : Promise.resolve([]),
        can('accounting_practice.review.view') || can('accounting_practice.review.manage') || can('accounting_practice.review.decide') ? apiRequest('/accounting-practice/reviews/', { organizationId: organization.id }) : Promise.resolve([]),
      ]);
      const invitationRows = inviteResult.status === 'fulfilled' ? asArray(inviteResult.value) : [];
      const assignmentRows = assignmentResult.status === 'fulfilled' ? asArray(assignmentResult.value) : [];
      const memberRows = memberResult.status === 'fulfilled' ? asArray(memberResult.value) : [];
      const reviewRows = reviewResult.status === 'fulfilled' ? asArray(reviewResult.value) : [];
      setInvitations(invitationRows);
      setAssignments(assignmentRows);
      setTeam(memberRows);
      setReviewItems(reviewRows);
      setTeamError(memberResult.status === 'rejected' ? (memberResult.reason?.message || 'Your firm role cannot view team membership.') : '');
      if (inviteResult.status === 'rejected' && can('access.user.invite')) setError(inviteResult.reason?.message || 'Unable to load client invitations.');
      if (assignmentResult.status === 'rejected') setError(assignmentResult.reason?.message || 'Unable to load client assignments.');

      const clientMap = new Map();
      invitationRows.filter((item) => item.accepted_organization_id && item.grant?.status === 'active').forEach((item) => {
        clientMap.set(item.accepted_organization_id, item);
      });
      assignmentRows.filter((item) => item.status === 'active' && item.client_grant_status === 'active').forEach((item) => {
        const existing = clientMap.get(item.client_organization_id);
        if (existing) {
          clientMap.set(item.client_organization_id, { ...existing, grant: { status: 'active', permissions: [...new Set([...(existing.grant?.permissions || []), ...(item.permissions || [])])] } });
        } else {
          clientMap.set(item.client_organization_id, {
            id: item.id,
            accepted_organization_id: item.client_organization_id,
            accepted_organization_name: item.client_organization_name,
            accepted_organization_business_type: '',
            accepted_organization_base_currency: item.client_organization_base_currency || 'NGN',
            accepted_at: item.created_at,
            grant: { status: 'active', permissions: item.permissions || [] },
          });
        }
      });
      const activeClients = [...clientMap.values()];
      setPracticeClients(activeClients);
      const draftResults = await Promise.allSettled(activeClients.map(async (item) => {
        const payload = await apiRequest('/journals/?status=draft&page_size=100', { organizationId: item.accepted_organization_id });
        return asArray(payload).map((journal) => ({
          ...journal,
          clientId: item.accepted_organization_id,
          clientName: item.accepted_organization_name || 'Client organization',
        }));
      }));
      setDraftJournals(draftResults.flatMap((result) => result.status === 'fulfilled' ? result.value : []));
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
  const accepted = practiceClients;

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

  const openClientWorkspace = async (client) => {
    if (!client?.accepted_organization_id || client.grant?.status !== 'active') return;
    setSelectedClient(client);
    setClientWorkspace(null);
    setClientLoading(true);
    setError('');
    setTab('client');
    try {
      const organizationId = client.accepted_organization_id;
      const me = await apiRequest('/me/', { organizationId });
      const granted = me.permissions || [];
      const can = (code) => granted.includes('*') || granted.includes(code);
      const periodStart = reportStart;
      setLedgerData(null);
      setSelectedLedgerAccountId('');
      const requests = await Promise.allSettled([
        can('accounting.account.view') ? apiRequest('/accounts/?active=true', { organizationId }) : Promise.resolve([]),
        can('accounting.journal.view') ? apiRequest('/journals/?page_size=100', { organizationId }) : Promise.resolve([]),
        can('reports.report.view') ? apiRequest(`/reports/trial-balance/?as_of=${reportEnd}`, { organizationId }) : Promise.resolve(null),
        can('reports.report.view') ? apiRequest(`/reports/balance-sheet/?as_of=${reportEnd}`, { organizationId }) : Promise.resolve(null),
        can('reports.report.view') ? apiRequest(`/reports/income-statement/?start=${periodStart}&end=${reportEnd}`, { organizationId }) : Promise.resolve(null),
        can('reports.report.view') ? apiRequest(`/reports/cash-flow/?start=${periodStart}&end=${reportEnd}`, { organizationId }) : Promise.resolve(null),
        can('accounting.ledger.view') ? apiRequest(`/reports/account-balances/?as_of=${reportEnd}`, { organizationId }) : Promise.resolve(null),
        can('reports.report.view') ? apiRequest(`/reports/retained-earnings/?as_of=${reportEnd}`, { organizationId }) : Promise.resolve(null),
        can('banking.account.view') ? apiRequest('/bank-accounts/?page_size=100', { organizationId }) : Promise.resolve([]),
        can('banking.reconciliation.view') ? apiRequest('/bank-transactions/?page_size=100', { organizationId }) : Promise.resolve([]),
        can('banking.reconciliation.view') ? apiRequest('/bank-reconciliations/?page_size=100', { organizationId }) : Promise.resolve([])
      ]);
      const valueAt = (index, fallback = null) => requests[index].status === 'fulfilled' ? requests[index].value : fallback;
      const errors = requests.map((result, index) => result.status === 'rejected' ? ({ index, message: result.reason?.message || 'Request failed' }) : null).filter(Boolean);
      setClientWorkspace({
        permissions: granted,
        currency: client.accepted_organization_base_currency || 'NGN',
        accounts: asArray(valueAt(0, [])),
        journals: asArray(valueAt(1, [])),
        trialBalance: valueAt(2),
        balanceSheet: valueAt(3),
        incomeStatement: valueAt(4),
        cashFlow: valueAt(5),
        accountBalances: valueAt(6),
        retainedEarnings: valueAt(7),
        bankAccounts: asArray(valueAt(8, [])),
        bankTransactions: asArray(valueAt(9, [])),
        bankReconciliations: asArray(valueAt(10, [])),
        errors
      });
    } catch (err) {
      setError(err.message || 'Unable to open this client accounting workspace.');
    } finally {
      setClientLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (!selectedClient || !selectedLedgerAccountId || !clientWorkspace?.permissions?.includes('accounting.ledger.view') && !clientWorkspace?.permissions?.includes('*')) {
      setLedgerData(null);
      return () => { cancelled = true; };
    }
    setLedgerLoading(true);
    setLedgerError('');
    apiRequest(`/reports/general-ledger/?account=${encodeURIComponent(selectedLedgerAccountId)}&start=${reportStart}&end=${reportEnd}`, {
      organizationId: selectedClient.accepted_organization_id,
    }).then((result) => { if (!cancelled) setLedgerData(result); })
      .catch((err) => { if (!cancelled) setLedgerError(err.message || 'Unable to load the general ledger.'); })
      .finally(() => { if (!cancelled) setLedgerLoading(false); });
    return () => { cancelled = true; };
  }, [selectedClient?.accepted_organization_id, selectedLedgerAccountId, reportStart, reportEnd, clientWorkspace?.permissions]);

  const createReview = async (journal) => {
    const reviewerId = reviewAssignees[`${journal.clientId}:${journal.id}`];
    if (!firm || !reviewerId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest('/accounting-practice/reviews/', {
        method: 'POST', organizationId: firm.id,
        body: {
          client_organization_id: journal.clientId,
          journal_id: journal.id,
          assigned_to_user_id: reviewerId,
        },
      });
      setNotice('Journal review assigned to the selected firm member.');
      await loadFirm(firm);
    } catch (err) { setError(err.message || 'Unable to assign this journal for review.'); }
    finally { setBusy(false); }
  };

  const updateReview = async (item, status) => {
    if (!firm) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/accounting-practice/reviews/${item.id}/`, {
        method: 'PATCH', organizationId: firm.id,
        body: { status, review_notes: reviewNotes[item.id] ?? item.review_notes ?? '' },
      });
      setNotice(`Review marked ${status.replaceAll('_', ' ')}. This does not post the client journal.`);
      await loadFirm(firm);
    } catch (err) { setError(err.message || 'Unable to update this review.'); }
    finally { setBusy(false); }
  };

  const postClientJournal = async (journal) => {
    if (!selectedClient || !clientWorkspace?.permissions?.includes('accounting.journal.post') && !clientWorkspace?.permissions?.includes('*')) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/journals/${journal.id}/post/`, { method: 'POST', organizationId: selectedClient.accepted_organization_id });
      await openClientWorkspace(selectedClient);
      await loadFirm(firm);
      setNotice(`Journal ${journal.reference || journal.id} was posted in ${selectedClient.accepted_organization_name}.`);
    } catch (err) {
      setError(err.message || 'Unable to post this journal.');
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
    { id: 'client', label: 'Client accounting', icon: FileText },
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
            ['Active client grants', accepted.filter((item) => item.grant?.status === 'active').length, ShieldCheck],
            ['Your firm permissions', permissions.length, LockKeyhole],
          ].map(([label, value, Icon]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between text-sm text-slate-500"><span>{label}</span><Icon size={18} className="text-violet-700" /></div><p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-slate-500">From your current firm workspace</p></div>)}
        </div>

        <nav className="mb-5 flex gap-2 overflow-x-auto pb-1">{nav.map(({id,label,icon:Icon}) => <button key={id} onClick={() => setTab(id)} className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium ${tab===id?'bg-violet-700 text-white':'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}><Icon size={16}/>{label}</button>)}</nav>

        {tab === 'clients' && <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 p-5"><div><h2 className="font-semibold">Client directory</h2><p className="mt-1 text-sm text-slate-500">Only client companies linked through invitations accepted by their owners.</p></div><span className="text-xs text-slate-500">{accepted.length} accepted</span></div>
          {!accepted.length ? <div className="p-5"><Empty title="No accepted client relationships yet" description="When a client owner accepts an invitation and grants access, that company will appear here." /></div> :
          <div className="divide-y divide-slate-100">{accepted.map((item) => <div key={item.id} className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
            <div><p className="font-semibold">{item.accepted_organization_name || 'Client organization'}</p><p className="mt-1 text-xs capitalize text-slate-500">{pretty(item.accepted_organization_business_type)} · {item.email || 'Assigned client engagement'}</p><p className="mt-2 text-xs text-slate-500">Accepted / assigned {date(item.accepted_at)}</p></div>
            <div className="flex flex-wrap items-center gap-2"><StatePill value={item.grant?.status || item.status} /><span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{item.grant?.permissions?.length || 0} approved permissions</span>{item.grant?.status === 'active' && <button onClick={() => openClientWorkspace(item)} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white">Open client workspace</button>}</div>
          </div>)}</div>}
        </section>}

        {tab === 'invitations' && <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center"><div><h2 className="font-semibold">Invitations & access</h2><p className="mt-1 text-sm text-slate-500">Invite client owners to authorize your firm to work with their company.</p></div><button disabled={!canInvite} onClick={() => setShowInvite(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16}/>Invite a client</button></div>
          {!canInvite && <p className="m-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Your current firm role does not include permission to invite clients.</p>}
          {!invitations.length ? <div className="p-5"><Empty title="No invitations yet" description="Create an invitation to start an owner-approved client relationship." /></div> :
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Client email</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Expires</th><th className="px-5 py-3">Client organization</th><th className="px-5 py-3">Access grant</th><th className="px-5 py-3"></th></tr></thead><tbody className="divide-y divide-slate-100">{invitations.map((item)=><tr key={item.id}><td className="px-5 py-3 font-medium">{item.email}</td><td className="px-5 py-3"><StatePill value={item.status}/></td><td className="px-5 py-3 whitespace-nowrap">{date(item.expires_at)}</td><td className="px-5 py-3">{item.accepted_organization_name || '—'}</td><td className="px-5 py-3">{item.grant ? <StatePill value={item.grant.status}/> : '—'}</td><td className="px-5 py-3">{item.status === 'pending' && canInvite && <button disabled={busy} onClick={()=>revokeInvitation(item)} className="text-xs font-semibold text-rose-700 hover:underline">Revoke</button>}</td></tr>)}</tbody></table></div>}
        </section>}

        {tab === 'queue' && <section className="space-y-5">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5"><h2 className="font-semibold">Assigned journal reviews</h2><p className="mt-1 text-sm text-slate-500">Review decisions are stored in the firm's tenant. Approval does not post or modify the client journal.</p></div>
            {!reviewItems.length ? <div className="p-5"><Empty title="No assigned reviews" description="Draft journals can be assigned by a practice manager to a firm member with review permission." /></div> :
            <div className="divide-y divide-slate-100">{reviewItems.map((item) => {
              const canManageReviews = permissions.includes('*') || permissions.includes('accounting_practice.review.manage');
              const canAct = canManageReviews || (item.assigned_to_email || '').toLowerCase() === currentUserEmail.toLowerCase();
              const linkedClient = accepted.find((client) => client.accepted_organization_id === item.client_organization_id);
              return <div key={item.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{item.client_organization_name}</p><p className="mt-1 text-sm text-slate-700">{item.journal_description} · {item.journal_reference || item.journal_id}</p><p className="mt-1 text-xs text-slate-500">{date(item.journal_date)} · Assigned to {item.assigned_to_name}</p></div><div className="flex items-center gap-2"><StatePill value={item.status}/><button disabled={!linkedClient} onClick={() => linkedClient && openClientWorkspace(linkedClient)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-40">Open client workspace</button></div></div>
                {item.review_notes && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{item.review_notes}</p>}
                {canAct && <div className="flex flex-wrap gap-2">
                  <textarea rows={2} value={reviewNotes[item.id] ?? item.review_notes ?? ''} onChange={(e) => setReviewNotes((current) => ({ ...current, [item.id]: e.target.value }))} placeholder="Reviewer notes or requested corrections" className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
                  {['pending','rejected'].includes(item.status) && <button disabled={busy} onClick={() => updateReview(item, 'in_review')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Start review</button>}
                  {item.status === 'in_review' && <><button disabled={busy} onClick={() => updateReview(item, 'approved')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Approve review</button><button disabled={busy} onClick={() => updateReview(item, 'rejected')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700">Request changes</button></>}
                </div>}
              </div>;
            })}</div>}
          </div>
          {(permissions.includes('*') || permissions.includes('accounting_practice.review.manage')) && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5"><h2 className="font-semibold">Unassigned draft journals</h2><p className="mt-1 text-sm text-slate-500">Assign a client draft journal to an active firm reviewer who also has client journal-view access.</p></div>
            {(() => {
              const assigned = new Set(reviewItems.map((item) => `${item.client_organization_id}:${item.journal_id}`));
              const unassigned = draftJournals.filter((item) => !assigned.has(`${item.clientId}:${item.id}`));
              return !unassigned.length ? <div className="p-5"><Empty title="No unassigned draft journals" description="There are no additional accessible draft journals waiting for a reviewer." /></div> :
                <div className="divide-y divide-slate-100">{unassigned.map((item) => <div key={item.clientId + item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="font-semibold">{item.clientName}</p><p className="mt-1 text-sm">{item.description || 'Journal entry'} · {item.reference || item.id}</p><p className="mt-1 text-xs text-slate-500">{date(item.entry_date)}</p></div><div className="flex gap-2"><select value={reviewAssignees[`${item.clientId}:${item.id}`] || ''} onChange={(e) => setReviewAssignees((current) => ({ ...current, [`${item.clientId}:${item.id}`]: e.target.value }))} className="max-w-[220px] rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"><option value="">Select reviewer</option>{team.filter((member) => {
                const rolePermissions = member.role_permissions || [];
                const canReview = rolePermissions.includes('*') || rolePermissions.includes('accounting_practice.review.decide');
                const hasClientLedgerAccess = rolePermissions.includes('*') || rolePermissions.includes('accounting_practice.client_access.view_all') || assignments.some((assignment) => assignment.status === 'active' && assignment.client_organization_id === item.clientId && assignment.staff_user_id === member.user_id && assignment.permissions.includes('accounting.journal.view'));
                return member.status === 'active' && canReview && hasClientLedgerAccess;
              }).map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name || member.email}</option>)}</select><button disabled={busy || !(reviewAssignees[`${item.clientId}:${item.id}`])} onClick={() => createReview(item)} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Assign review</button></div></div>)}</div>;
            })()}
          </div>}
        </section>}
        {tab === 'team' && <PracticeTeamPanel firmId={firm.id} firmPermissions={permissions} clients={accepted} members={team} teamError={teamError} onChanged={() => loadFirm(firm)}/>}
        {tab === 'client' && <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="font-semibold">{selectedClient?.accepted_organization_name || 'Client accounting workspace'}</h2><p className="mt-1 text-xs text-slate-500">Client tenant · requests are made using the approved organization context.</p></div><div className="flex flex-wrap items-center gap-2"><label className="text-xs text-slate-500">From<input type="date" value={reportStart} onChange={(e) => setReportStart(e.target.value)} className="ml-1 rounded border border-slate-300 px-2 py-1.5 text-xs"/></label><label className="text-xs text-slate-500">To<input type="date" value={reportEnd} onChange={(e) => setReportEnd(e.target.value)} className="ml-1 rounded border border-slate-300 px-2 py-1.5 text-xs"/></label><button onClick={() => selectedClient && openClientWorkspace(selectedClient)} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white">Refresh reports</button><button onClick={() => { setSelectedClient(null); setClientWorkspace(null); setTab('clients'); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Back to clients</button></div></div>
          {clientLoading ? <div className="p-8 text-center text-sm text-slate-500">Loading client accounting records…</div> : !clientWorkspace ? <div className="p-5"><Empty title="Client workspace not loaded" description="Check that the grant is active and the approved permission scope includes the requested accounting modules." /></div> :
          <div className="space-y-5 p-5">
            <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Chart of accounts</p><p className="mt-1 text-2xl font-semibold">{clientWorkspace.accounts.length}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Journal entries</p><p className="mt-1 text-2xl font-semibold">{clientWorkspace.journals.length}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Trial balance</p><p className="mt-1 text-sm font-semibold">{clientWorkspace.trialBalance ? 'Available' : 'Not granted'}</p></div></div>
            <div><h3 className="mb-2 font-semibold">Chart of accounts</h3><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[520px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Account</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Category</th></tr></thead><tbody className="divide-y divide-slate-100">{clientWorkspace.accounts.map((account)=><tr key={account.id}><td className="px-4 py-3">{account.code}</td><td className="px-4 py-3 font-medium">{account.name}</td><td className="px-4 py-3">{account.account_type}</td><td className="px-4 py-3">{account.category}</td></tr>)}</tbody></table></div></div>
            <div><h3 className="mb-2 font-semibold">Journal register</h3><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Description</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{clientWorkspace.journals.map((journal)=><tr key={journal.id}><td className="px-4 py-3 whitespace-nowrap">{date(journal.entry_date)}</td><td className="px-4 py-3">{journal.reference || '—'}</td><td className="px-4 py-3">{journal.description}</td><td className="px-4 py-3"><StatePill value={journal.status}/></td><td className="px-4 py-3">{journal.status === 'draft' && (clientWorkspace.permissions.includes('*') || clientWorkspace.permissions.includes('accounting.journal.post')) ? <button disabled={busy} onClick={()=>postClientJournal(journal)} className="text-xs font-semibold text-violet-700 hover:underline">Post journal</button> : '—'}</td></tr>)}</tbody></table></div></div>
            <div className="grid gap-4 lg:grid-cols-2"><FinancialReportPanel title="Trial balance" data={clientWorkspace.trialBalance} currency={clientWorkspace.currency || 'NGN'}/><FinancialReportPanel title="Balance sheet" data={clientWorkspace.balanceSheet} currency={clientWorkspace.currency || 'NGN'}/><FinancialReportPanel title="Income statement" data={clientWorkspace.incomeStatement} currency={clientWorkspace.currency || 'NGN'}/><FinancialReportPanel title="Cash flow statement" data={clientWorkspace.cashFlow} currency={clientWorkspace.currency || 'NGN'}/><FinancialReportPanel title="Retained earnings" data={clientWorkspace.retainedEarnings} currency={clientWorkspace.currency || 'NGN'}/><FinancialReportPanel title="Account balances" data={clientWorkspace.accountBalances} currency={clientWorkspace.currency || 'NGN'}/></div>
            {(clientWorkspace.permissions.includes('*') || clientWorkspace.permissions.includes('accounting.ledger.view')) && <section className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">General ledger</h3><p className="mt-1 text-xs text-slate-500">Account-level posted and reversed journal activity for the selected date range.</p></div><select aria-label="Ledger account" value={selectedLedgerAccountId} onChange={(e) => setSelectedLedgerAccountId(e.target.value)} className="min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select account</option>{clientWorkspace.accounts.map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</select></div>{ledgerLoading ? <p className="mt-4 text-sm text-slate-500">Loading ledger…</p> : ledgerError ? <p role="alert" className="mt-4 text-sm text-rose-700">{ledgerError}</p> : ledgerData ? <><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Opening balance</p><p className="mt-1 font-semibold">{ledgerData.opening_balance} {clientWorkspace.currency}</p></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Closing balance</p><p className="mt-1 font-semibold">{ledgerData.closing_balance} {clientWorkspace.currency}</p></div></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Journal</th><th className="px-3 py-2">Description</th><th className="px-3 py-2 text-right">Debit</th><th className="px-3 py-2 text-right">Credit</th><th className="px-3 py-2 text-right">Running balance</th></tr></thead><tbody className="divide-y divide-slate-100">{(ledgerData.entries || []).map((entry, index) => <tr key={entry.journal_id + ':' + index}><td className="px-3 py-2 whitespace-nowrap">{date(entry.date)}</td><td className="px-3 py-2">{entry.reference || entry.journal_id}</td><td className="px-3 py-2">{entry.description}</td><td className="px-3 py-2 text-right tabular-nums">{entry.debit}</td><td className="px-3 py-2 text-right tabular-nums">{entry.credit}</td><td className="px-3 py-2 text-right tabular-nums">{entry.running_balance}</td></tr>)}</tbody></table></div></> : <p className="mt-4 text-sm text-slate-500">Select an account to view its ledger.</p>}</section>}
            {(clientWorkspace.bankAccounts.length || clientWorkspace.bankTransactions.length || clientWorkspace.bankReconciliations.length) > 0 && <section className="rounded-xl border border-slate-200 bg-white p-4"><div className="mb-3"><h3 className="font-semibold">Bank reconciliation overview</h3><p className="mt-1 text-xs text-slate-500">Read-only client bank data. Reconciliation changes remain subject to the client's banking permissions.</p></div><div className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Bank accounts</p><p className="mt-1 text-xl font-semibold">{clientWorkspace.bankAccounts.length}</p></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Statement transactions</p><p className="mt-1 text-xl font-semibold">{clientWorkspace.bankTransactions.length}</p></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Reconciliations</p><p className="mt-1 text-xl font-semibold">{clientWorkspace.bankReconciliations.length}</p></div></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Bank account</th><th className="px-3 py-2">Bank</th><th className="px-3 py-2">Currency</th><th className="px-3 py-2">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{clientWorkspace.bankAccounts.map((account)=><tr key={account.id}><td className="px-3 py-2 font-medium">{account.name}</td><td className="px-3 py-2">{account.bank_name || '—'}</td><td className="px-3 py-2">{account.currency}</td><td className="px-3 py-2"><StatePill value={account.is_active ? 'active' : 'inactive'}/></td></tr>)}</tbody></table></div><div className="mt-4 space-y-4">
              {clientWorkspace.bankReconciliations.length > 0 && <div><h4 className="mb-2 text-sm font-semibold">Reconciliation periods</h4><div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Bank account</th><th className="px-3 py-2">Period</th><th className="px-3 py-2 text-right">Statement closing balance</th><th className="px-3 py-2">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{clientWorkspace.bankReconciliations.map((item) => <tr key={item.id}><td className="px-3 py-2">{item.bank_account_name}</td><td className="px-3 py-2">{date(item.start_date)} – {date(item.end_date)}</td><td className="px-3 py-2 text-right tabular-nums">{item.statement_closing_balance}</td><td className="px-3 py-2"><StatePill value={item.status}/></td></tr>)}</tbody></table></div></div>}
              {clientWorkspace.bankTransactions.length > 0 && <div><h4 className="mb-2 text-sm font-semibold">Recent statement transactions</h4><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Bank account</th><th className="px-3 py-2">Description</th><th className="px-3 py-2">Reference</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2">Match status</th></tr></thead><tbody className="divide-y divide-slate-100">{clientWorkspace.bankTransactions.map((item) => <tr key={item.id}><td className="px-3 py-2 whitespace-nowrap">{date(item.date)}</td><td className="px-3 py-2">{clientWorkspace.bankAccounts.find((account) => account.id === item.bank_account_id)?.name || 'Bank account'}</td><td className="px-3 py-2">{item.description}</td><td className="px-3 py-2">{item.reference || '—'}</td><td className="px-3 py-2 text-right tabular-nums">{item.amount}</td><td className="px-3 py-2"><StatePill value={item.status}/></td></tr>)}</tbody></table></div></div>}
            </div>
            <p className="mt-3 text-xs text-slate-500">Unmatched statement lines: {clientWorkspace.bankTransactions.filter((item) => item.status === 'unmatched').length} · Matched lines: {clientWorkspace.bankTransactions.filter((item) => item.status === 'matched').length} · Draft reconciliations: {clientWorkspace.bankReconciliations.filter((item) => item.status === 'draft').length}</p></section>}
            {clientWorkspace.errors?.length > 0 && <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Some client accounting data could not be loaded: {clientWorkspace.errors.map((item) => item.message).join('; ')}</div>}
            <p className="text-xs text-slate-500">All data above is fetched from the selected client organisation. Posting remains subject to the client's live grant and backend permissions.</p>
          </div>}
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
