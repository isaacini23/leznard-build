'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Plus, RefreshCw, Save } from 'lucide-react';
import { apiRequest } from '../../lib/api';

function rowsFrom(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.results)) return value.results;
  if (Array.isArray(value?.data)) return value.data;
  return [];
}

function money(value, currency = 'NGN') {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount)) return String(value ?? '—');
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return amount.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function Field({ label, children }) {
  return <label className="block space-y-1.5"><span className="text-xs font-medium text-slate-600">{label}</span>{children}</label>;
}

function Input(props) {
  return <input {...props} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />;
}

function Select({ children, ...props }) {
  return <select {...props} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100">{children}</select>;
}

function Button({ children, secondary = false, disabled = false, ...props }) {
  return <button {...props} disabled={disabled} className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${secondary ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50' : 'bg-violet-700 text-white hover:bg-violet-800'}`}>{children}</button>;
}

function Panel({ title, description, children, action }) {
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3"><div><h2 className="text-sm font-semibold text-slate-900">{title}</h2>{description && <p className="mt-1 text-xs text-slate-500">{description}</p>}</div>{action}</div><div className="p-4">{children}</div></section>;
}

function Empty({ children }) {
  return <div className="rounded-lg border border-dashed border-slate-200 px-4 py-7 text-center text-sm text-slate-500">{children}</div>;
}

export default function SubcontractorManagementView({ organizationId, permissions = [] }) {
  const has = useCallback((code) => permissions.includes('*') || permissions.includes(code), [permissions]);
  const canProjectView = has('construction.project.view');
  const canProjectManage = has('construction.project.manage');
  const canMoney = has('construction.payment.record');
  const canViewContacts = has('contacts.contact.view');
  const canViewAccounts = has('accounting.account.view');
  const canViewBills = has('purchases.bill.view');

  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [subcontracts, setSubcontracts] = useState([]);
  const [budgetLines, setBudgetLines] = useState([]);
  const [subcontractId, setSubcontractId] = useState('');
  const [claims, setClaims] = useState([]);
  const [subcontractorContacts, setSubcontractorContacts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [purchaseBills, setPurchaseBills] = useState([]);
  const [currency, setCurrency] = useState('NGN');
  const [draft, setDraft] = useState({ subcontractor: '', description: '', contract_sum: '', retention_percent: '5', budget_line: '' });
  const [claimDraft, setClaimDraft] = useState({ claim_date: today(), gross_amount: '', description: '' });
  const [paymentDraft, setPaymentDraft] = useState({ account: '', amount: '', payment_date: today() });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const selectedProject = useMemo(() => projects.find((p) => String(p.id) === String(projectId)) || null, [projects, projectId]);
  const selectedSubcontract = useMemo(() => subcontracts.find((s) => String(s.id) === String(subcontractId)) || null, [subcontracts, subcontractId]);
  const selectedSubcontractorContact = useMemo(() => subcontractorContacts.find((c) => String(c.id) === String(selectedSubcontract?.subcontractor)) || null, [subcontractorContacts, selectedSubcontract]);
  const canCertifyClaims = Boolean(selectedSubcontractorContact?.roles?.some((role) => role.role === 'supplier'));
  const bankCashAccounts = useMemo(() => accounts.filter((a) => a.is_active && ['bank', 'cash'].includes(a.account_type)), [accounts]);

  const loadBase = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError('');
    const results = await Promise.allSettled([
      apiRequest('/projects/', { organizationId }),
      canViewContacts ? apiRequest('/contacts/?role=subcontractor&is_active=true', { organizationId }) : Promise.resolve([]),
      canViewAccounts ? apiRequest('/accounts/?active=true', { organizationId }) : Promise.resolve([]),
      canViewBills ? apiRequest('/purchase-bills/', { organizationId }) : Promise.resolve([]),
      apiRequest('/organizations/current/', { organizationId }),
    ]);
    if (results[0].status === 'fulfilled') {
      const rows = rowsFrom(results[0].value);
      setProjects(rows);
      setProjectId((current) => current && rows.some((p) => String(p.id) === String(current)) ? current : String(rows[0]?.id || ''));
    } else {
      setError(results[0].reason?.message || 'Unable to load projects.');
    }
    if (results[1].status === 'fulfilled') setSubcontractorContacts(rowsFrom(results[1].value));
    if (results[2].status === 'fulfilled') setAccounts(rowsFrom(results[2].value));
    if (results[3].status === 'fulfilled') setPurchaseBills(rowsFrom(results[3].value));
    if (results[4].status === 'fulfilled') setCurrency(results[4].value?.base_currency || 'NGN');
    setLoading(false);
  }, [organizationId, canViewContacts, canViewAccounts, canViewBills, refreshKey]);

  useEffect(() => { loadBase(); }, [loadBase]);

  const loadProjectSubcontracts = useCallback(async () => {
    if (!organizationId || !projectId) {
      setSubcontracts([]);
      setBudgetLines([]);
      setSubcontractId('');
      return;
    }
    const [subcontractResult, budgetResult] = await Promise.allSettled([
      apiRequest(`/projects/${projectId}/subcontracts/`, { organizationId }),
      apiRequest(`/projects/${projectId}/budget/`, { organizationId }),
    ]);
    if (subcontractResult.status === 'fulfilled') {
      const rows = rowsFrom(subcontractResult.value);
      setSubcontracts(rows);
      setSubcontractId((current) => current && rows.some((s) => String(s.id) === String(current)) ? current : String(rows[0]?.id || ''));
    } else {
      setSubcontracts([]);
      setSubcontractId('');
      setError(subcontractResult.reason?.message || 'Unable to load project subcontracts.');
    }
    setBudgetLines(budgetResult.status === 'fulfilled' ? rowsFrom(budgetResult.value) : []);
  }, [organizationId, projectId, refreshKey]);

  useEffect(() => { loadProjectSubcontracts(); }, [loadProjectSubcontracts]);

  const loadClaims = useCallback(async () => {
    if (!organizationId || !subcontractId) {
      setClaims([]);
      return;
    }
    try {
      setClaims(rowsFrom(await apiRequest(`/subcontracts/${subcontractId}/claims/`, { organizationId })));
    } catch (e) {
      setClaims([]);
      setError(e.message || 'Unable to load subcontract claims.');
    }
  }, [organizationId, subcontractId, refreshKey]);

  useEffect(() => { loadClaims(); }, [loadClaims]);

  async function runAction(action, message) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(message);
      setRefreshKey((v) => v + 1);
      return true;
    } catch (e) {
      setError(e.message || 'The request could not be completed.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createSubcontract(event) {
    event.preventDefault();
    const saved = await runAction(async () => {
      const row = await apiRequest(`/projects/${projectId}/subcontracts/`, {
        method: 'POST', organizationId,
        body: { ...draft, budget_line: draft.budget_line || null },
      });
      if (row?.id) setSubcontractId(String(row.id));
      setDraft({ subcontractor: '', description: '', contract_sum: '', retention_percent: '5', budget_line: '' });
    }, 'Subcontract created.');
    return saved;
  }

  async function createClaim(event) {
    event.preventDefault();
    const saved = await runAction(async () => {
      await apiRequest(`/subcontracts/${subcontractId}/claims/`, {
        method: 'POST', organizationId, body: claimDraft,
      });
      setClaimDraft({ claim_date: today(), gross_amount: '', description: '' });
    }, 'Claim saved as a draft.');
    return saved;
  }

  function certifyClaim(claim) {
    return runAction(
      () => apiRequest(`/claims/${claim.id}/certify/`, {
        method: 'POST', organizationId,
        body: { due_days: 30, post: false },
      }),
      'Claim certified. A draft purchase bill was created; review and post it in Invoices & Bills before paying.'
    );
  }

  function cancelClaim(claim) {
    return runAction(
      () => apiRequest(`/claims/${claim.id}/cancel/`, { method: 'POST', organizationId }),
      'Draft claim cancelled.'
    );
  }

  function payClaim(claim) {
    if (!paymentDraft.account) {
      setError('Choose a bank or cash account before paying this claim.');
      return;
    }
    return runAction(
      () => apiRequest(`/claims/${claim.id}/pay/`, {
        method: 'POST', organizationId,
        body: { account: paymentDraft.account, amount: paymentDraft.amount || null, payment_date: paymentDraft.payment_date },
      }),
      'Claim payment posted.'
    );
  }

  function releaseRetention(claim) {
    if (!paymentDraft.account) {
      setError('Choose a bank or cash account before releasing retention.');
      return;
    }
    return runAction(
      () => apiRequest(`/claims/${claim.id}/release-retention/`, {
        method: 'POST', organizationId,
        body: { account: paymentDraft.account, amount: paymentDraft.amount || null, payment_date: paymentDraft.payment_date },
      }),
      'Subcontract retention payment posted.'
    );
  }

  const billForClaim = (claim) => purchaseBills.find((bill) => String(bill.id) === String(claim.purchase_bill));
  const billStatus = (claim) => billForClaim(claim)?.status || 'not_loaded';

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading subcontractor workspace…</div>;
  if (!canProjectView) return <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Your role does not include construction project viewing permission.</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><h1 className="text-xl font-semibold text-slate-900">Subcontractors</h1><p className="mt-1 text-sm text-slate-500">Manage subcontract agreements, progress claims, certification, payments and retention.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Select project" value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">Select project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</Select>
          <Button secondary onClick={() => setRefreshKey((v) => v + 1)} disabled={busy}><RefreshCw size={14} /> Refresh</Button>
        </div>
      </div>
      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"><AlertCircle size={15} />{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}
      {!selectedProject ? <Empty>Create a construction project first, then select it here to manage subcontractors.</Empty> : <>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
          <Panel title="Subcontract register" description="Agreements linked to the selected project." action={<span className="text-xs text-slate-500">{subcontracts.length} records</span>}>
            {subcontracts.length ? <div className="space-y-2">{subcontracts.map((s) => <button key={s.id} type="button" onClick={() => setSubcontractId(String(s.id))} className={`w-full rounded-lg border p-3 text-left ${String(subcontractId) === String(s.id) ? 'border-violet-300 bg-violet-50' : 'border-slate-200 hover:bg-slate-50'}`}><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold text-slate-900">{s.subcontractor_name || 'Subcontractor'}</span><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] text-slate-600">{s.status}</span></div><p className="mt-1 text-xs text-slate-600">{s.description}</p><p className="mt-1 text-xs text-slate-500">{money(s.claimed, currency)} claimed of {money(s.contract_sum, currency)} · {s.retention_percent}% retention</p></button>)}</div> : <Empty>No subcontracts have been registered for this project.</Empty>}
          </Panel>
          <Panel title="Create subcontract" description="Select a contact with the Subcontractor role and allocate the contract to an optional budget line.">
            {canProjectManage && canViewContacts ? <form onSubmit={createSubcontract} className="grid gap-3">
              <Field label="Subcontractor"><Select required value={draft.subcontractor} onChange={(e) => setDraft({ ...draft, subcontractor: e.target.value })}><option value="">Select subcontractor</option>{subcontractorContacts.map((c) => <option key={c.id} value={c.id}>{c.display_name || c.name || c.email}</option>)}</Select></Field>
              <Field label="Scope of work"><Input required maxLength={300} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Contract sum"><Input required type="number" min="0.01" step="0.01" value={draft.contract_sum} onChange={(e) => setDraft({ ...draft, contract_sum: e.target.value })} /></Field><Field label="Retention (%)"><Input required type="number" min="0" max="100" step="0.01" value={draft.retention_percent} onChange={(e) => setDraft({ ...draft, retention_percent: e.target.value })} /></Field></div>
              <Field label="Project budget line (optional)"><Select value={draft.budget_line} onChange={(e) => setDraft({ ...draft, budget_line: e.target.value })}><option value="">No budget line</option>{budgetLines.map((line) => <option key={line.id} value={line.id}>{line.description}</option>)}</Select></Field>
              <Button type="submit" disabled={busy || !subcontractorContacts.length}><Plus size={14} /> Create subcontract</Button>
              <p className="text-[11px] text-slate-500">To certify claims, the selected contact must also have the Supplier role so the generated purchase bill can be paid.</p>
              {!subcontractorContacts.length && <p className="text-xs text-amber-700">Add a contact with the Subcontractor role first.</p>}
            </form> : <p className="text-sm text-slate-500">Creating subcontracts requires project management and contact viewing permissions.</p>}
          </Panel>
        </div>

        {selectedSubcontract && <Panel title="Progress claims" description={`Claims for ${selectedSubcontract.subcontractor_name || 'the selected subcontractor'} · ${selectedSubcontract.description}`}>
          {canMoney && <form onSubmit={createClaim} className="mb-4 grid gap-3 border-b border-slate-100 pb-4 sm:grid-cols-[160px_180px_1fr_auto]">
            <Field label="Claim date"><Input required type="date" value={claimDraft.claim_date} onChange={(e) => setClaimDraft({ ...claimDraft, claim_date: e.target.value })} /></Field>
            <Field label="Gross claim"><Input required type="number" min="0.01" step="0.01" value={claimDraft.gross_amount} onChange={(e) => setClaimDraft({ ...claimDraft, gross_amount: e.target.value })} /></Field>
            <Field label="Description"><Input value={claimDraft.description} onChange={(e) => setClaimDraft({ ...claimDraft, description: e.target.value })} /></Field>
            <div className="self-end"><Button type="submit" disabled={busy || selectedSubcontract.status !== 'active'}><Plus size={14} /> Add claim</Button></div>
          </form>}
          {canMoney && canViewAccounts && canViewBills && <div className="mb-4 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
            <Field label="Payment / retention account"><Select value={paymentDraft.account} onChange={(e) => setPaymentDraft({ ...paymentDraft, account: e.target.value })}><option value="">Select bank or cash account</option>{bankCashAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select></Field>
            <Field label="Payment date"><Input type="date" required value={paymentDraft.payment_date} onChange={(e) => setPaymentDraft({ ...paymentDraft, payment_date: e.target.value })} /></Field>
            <Field label="Optional amount"><Input type="number" min="0.01" step="0.01" value={paymentDraft.amount} onChange={(e) => setPaymentDraft({ ...paymentDraft, amount: e.target.value })} placeholder="Leave blank to pay full amount" /></Field>
          </div>}
          {claims.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-3 py-3">Claim</th><th className="px-3 py-3">Date</th><th className="px-3 py-3">Gross</th><th className="px-3 py-3">Net payable</th><th className="px-3 py-3">Retention held</th><th className="px-3 py-3">Bill status</th><th className="px-3 py-3">Status / actions</th></tr></thead><tbody className="divide-y divide-slate-100">{claims.map((claim) => {
            const bill = billForClaim(claim);
            const postedBill = bill?.status === 'posted';
            return <tr key={claim.id} className="align-top"><td className="px-3 py-3 font-medium text-slate-800">#{claim.number}<p className="mt-1 font-normal text-slate-500">{claim.description || 'Progress claim'}</p></td><td className="px-3 py-3">{claim.claim_date}</td><td className="px-3 py-3">{money(claim.gross_amount, currency)}</td><td className="px-3 py-3">{money(claim.net_payable, currency)}</td><td className="px-3 py-3">{money(claim.retention_held, currency)}</td><td className="px-3 py-3">{claim.purchase_bill ? (bill ? bill.status : 'Bill not loaded') : 'Not certified'}</td><td className="px-3 py-3"><div className="flex flex-wrap gap-1"><span className="mr-1 rounded bg-slate-100 px-2 py-1">{claim.status}</span>{claim.status === 'draft' && canMoney && <><button type="button" disabled={busy || !canCertifyClaims} onClick={() => certifyClaim(claim)} className="rounded border border-violet-200 px-2 py-1 text-[10px] text-violet-800">Certify (create draft bill)</button><button type="button" disabled={busy} onClick={() => cancelClaim(claim)} className="rounded border border-rose-200 px-2 py-1 text-[10px] text-rose-700">Cancel</button></>}{claim.status === 'certified' && postedBill && canMoney && canViewAccounts && canViewBills && <><button type="button" disabled={busy || !paymentDraft.account} onClick={() => payClaim(claim)} className="rounded border border-emerald-200 px-2 py-1 text-[10px] text-emerald-700">Pay claim</button>{Number(claim.retention_held || 0) > 0 && <button type="button" disabled={busy || !paymentDraft.account} onClick={() => releaseRetention(claim)} className="rounded border border-violet-200 px-2 py-1 text-[10px] text-violet-700">Release retention</button>}</>}</div>{claim.status === 'certified' && !postedBill && <p className="mt-2 max-w-xs text-[10px] text-amber-700">Review and post the linked purchase bill in Invoices & Bills before recording payment.</p>}</td></tr>;
          })}</tbody></table></div> : <Empty>No claims have been submitted for this subcontract.</Empty>}
          {claims.some((claim) => claim.status === 'draft') && canMoney && !canCertifyClaims && <p className="mt-3 text-xs text-amber-700">The selected subcontractor contact also needs the Supplier role before a draft claim can be certified into a purchase bill.</p>}
          {canMoney && (!canViewAccounts || !canViewBills) && <p className="mt-3 text-xs text-amber-700">Claim certification is available. Recording payments additionally requires account viewing and purchase-bill viewing permissions.</p>}
          <p className="mt-3 text-[11px] text-slate-500">Certification creates a purchase bill for the gross claim and leaves it as a draft for review. Payment is enabled only after that bill is posted. Retention can be released only after the net claim amount has been paid; the backend enforces these accounting rules.</p>
        </Panel>}
      </>}
    </div>
  );
}
