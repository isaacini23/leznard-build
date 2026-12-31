'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, BarChart3, Boxes, CalendarDays, ClipboardList, HardHat, Plus, RefreshCw, Save, Truck } from 'lucide-react';
import { apiRequest } from '../../lib/api';

const TABS = [
  { id: 'projects', label: 'Projects', icon: HardHat },
  { id: 'progress', label: 'Site progress', icon: ClipboardList },
  { id: 'materials', label: 'Materials & stores', icon: Boxes },
  { id: 'costs', label: 'Cost control', icon: BarChart3 },
  { id: 'reports', label: 'Project reports', icon: CalendarDays },
];

const COST_TYPES = [
  ['labour', 'Labour'], ['materials', 'Materials'], ['subcontractors', 'Subcontractors'],
  ['equipment', 'Equipment and plant'], ['overhead', 'Site overhead'], ['other', 'Other'],
];

function rowsFrom(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.results)) return value.results;
  if (Array.isArray(value?.data)) return value.data;
  return [];
}
function money(value, currency = 'NGN') {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return String(value ?? '—');
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(number); }
  catch { return number.toLocaleString(undefined, { maximumFractionDigits: 2 }); }
}
function dateToday() { return new Date().toISOString().slice(0, 10); }
function linesToArray(value) { return String(value || '').split('\n').map((line) => line.trim()).filter(Boolean); }

function Field({ label, children, className = '' }) {
  return <label className={`block space-y-1.5 ${className}`}><span className="text-xs font-medium text-slate-600">{label}</span>{children}</label>;
}
function Input({ className = '', ...props }) {
  return <input {...props} className={`w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 disabled:bg-slate-50 ${className}`} />;
}
function Select({ children, ...props }) {
  return <select {...props} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100">{children}</select>;
}
function Textarea({ ...props }) {
  return <textarea {...props} rows={3} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />;
}
function Button({ children, secondary = false, disabled = false, ...props }) {
  return <button {...props} disabled={disabled} className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${secondary ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50' : 'bg-violet-700 text-white hover:bg-violet-800'}`}>{children}</button>;
}
function Panel({ title, description, action, children }) {
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5"><div><h2 className="text-sm font-semibold text-slate-900">{title}</h2>{description && <p className="mt-1 text-xs text-slate-500">{description}</p>}</div>{action}</div><div className="p-4 sm:p-5">{children}</div></section>;
}
function Empty({ children = 'No records found for this project yet.' }) {
  return <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">{children}</div>;
}
function ErrorNote({ children }) {
  return children ? <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"><AlertCircle size={15} className="mt-0.5 shrink-0" />{children}</div> : null;
}
function Table({ columns, rows, empty = 'No records found.' }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{columns.map((c) => <th key={c.key} className="px-3 py-3 font-semibold">{c.label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr key={row.id || index} className="align-top hover:bg-slate-50/70">{columns.map((c) => <td key={c.key} className="px-3 py-3 text-slate-700">{c.render ? c.render(row) : String(row[c.key] ?? '—')}</td>)}</tr>)}</tbody></table></div>;
}
function Stat({ label, value, hint }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-xl font-semibold text-slate-900">{value}</p>{hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}</div>;
}

export default function ConstructionManagementView({ organizationId, title, permissions = [] }) {
  const has = useCallback((code) => permissions.includes('*') || permissions.includes(code), [permissions]);
  const canProjectView = has('construction.project.view');
  const canProjectManage = has('construction.project.manage');
  const canSiteView = has('construction.site.view');
  const canSiteManage = has('construction.site.manage');
  const canDiaryView = has('construction.diary.view');
  const canDiaryPrepare = has('construction.diary.prepare');
  const canDiarySubmit = has('construction.diary.submit');
  const canDiaryApprove = has('construction.diary.approve');
  const canItemView = has('inventory.item.view');
  const canStoreView = has('inventory.store.view');
  const canStockView = has('inventory.stock.view');
  const canViewMaterials = canItemView || canStoreView || canStockView;
  const canStockMove = has('inventory.stock.movement.manage');
  const canStockReserve = has('inventory.stock.reservation.manage');
  const canRecordProjectMoney = has('construction.payment.record');

  const [tab, setTab] = useState('projects');
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [editingProject, setEditingProject] = useState(false);
  const [clients, setClients] = useState([]);
  const [sites, setSites] = useState([]);
  const [reports, setReports] = useState([]);
  const [summary, setSummary] = useState(null);
  const [budgetLines, setBudgetLines] = useState([]);
  const [variations, setVariations] = useState([]);
  const [projectCosts, setProjectCosts] = useState([]);
  const [boqItems, setBoqItems] = useState([]);
  const [valuations, setValuations] = useState([]);
  const [purchaseBills, setPurchaseBills] = useState([]);
  const [items, setItems] = useState([]);
  const [stores, setStores] = useState([]);
  const [balances, setBalances] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [movements, setMovements] = useState([]);
  const [currency, setCurrency] = useState('NGN');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [projectDraft, setProjectDraft] = useState({ code: '', name: '', client: '', status: 'planning', start_date: '', end_date: '', site_address: '', contract_value: '0', client_retention_percent: '0', notes: '' });
  const [siteDraft, setSiteDraft] = useState({ site_code: '', name: '', site_type: 'building', address: '', location_description: '', start_date: '', expected_completion_date: '' });
  const [diaryDraft, setDiaryDraft] = useState({ report_date: dateToday(), weather: '', working_conditions: '', workers_on_site: '0', work_activities: '', work_progress: '', quantities_completed: '', materials_received: '', materials_used: '', equipment_present: '', delays_and_reasons: '', site_instructions: '', safety_observations: '', safety_incidents: '', general_remarks: '' });
  const [budgetDraft, setBudgetDraft] = useState({ cost_type: 'materials', description: '', budget_amount: '' });
  const [variationDraft, setVariationDraft] = useState({ description: '', amount: '' });
  const [costDraft, setCostDraft] = useState({ purchase_bill: '', budget_line: '' });
  const [boqDraft, setBoqDraft] = useState({ section: '', item_no: '', description: '', unit: 'no', quantity: '', rate: '' });
  const [valuationMeasurements, setValuationMeasurements] = useState({});
  const [valuationDate, setValuationDate] = useState(dateToday());
  const [valuationDescription, setValuationDescription] = useState('');
  const [materialDraft, setMaterialDraft] = useState({ movement_type: 'issue', item: '', store: '', quantity: '', movement_date: dateToday(), reason: 'Issued to construction project', notes: '' });
  const [reservationDraft, setReservationDraft] = useState({ item: '', store: '', quantity: '' });
  const [siteSelected, setSiteSelected] = useState('');

  const selectedProject = useMemo(() => projects.find((p) => String(p.id) === String(projectId)) || null, [projects, projectId]);

  const loadBase = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError('');
    const [projectResult, clientResult, profileResult, itemResult, storeResult, balanceResult, reservationResult, movementResult, billResult] = await Promise.allSettled([
      apiRequest('/projects/', { organizationId }),
      apiRequest('/contacts/?role=customer&is_active=true', { organizationId }),
      apiRequest('/organizations/current/', { organizationId }),
      canItemView ? apiRequest('/inventory/items/', { organizationId }) : Promise.resolve([]),
      canStoreView ? apiRequest('/inventory/stores/', { organizationId }) : Promise.resolve([]),
      canStockView ? apiRequest('/inventory/stock-balances/', { organizationId }) : Promise.resolve([]),
      canStockView ? apiRequest('/inventory/reservations/', { organizationId }) : Promise.resolve([]),
      canStockView ? apiRequest('/inventory/stock-movements/', { organizationId }) : Promise.resolve([]),
      has('purchases.bill.view') ? apiRequest('/purchase-bills/', { organizationId }) : Promise.resolve([]),
    ]);
    if (projectResult.status === 'fulfilled') {
      const rows = rowsFrom(projectResult.value);
      setProjects(rows);
      setProjectId((current) => current && rows.some((p) => String(p.id) === String(current)) ? current : String(rows[0]?.id || ''));
    } else setError(projectResult.reason?.message || 'Unable to load construction projects.');
    if (clientResult.status === 'fulfilled') setClients(rowsFrom(clientResult.value));
    if (profileResult.status === 'fulfilled') setCurrency(profileResult.value?.base_currency || 'NGN');
    if (itemResult.status === 'fulfilled') setItems(rowsFrom(itemResult.value));
    if (storeResult.status === 'fulfilled') setStores(rowsFrom(storeResult.value));
    if (balanceResult.status === 'fulfilled') setBalances(rowsFrom(balanceResult.value));
    if (reservationResult.status === 'fulfilled') setReservations(rowsFrom(reservationResult.value));
    if (movementResult.status === 'fulfilled') setMovements(rowsFrom(movementResult.value));
    if (billResult.status === 'fulfilled') setPurchaseBills(rowsFrom(billResult.value));
    setLoading(false);
  }, [organizationId, canItemView, canStoreView, canStockView, has, refreshKey]);

  useEffect(() => { loadBase(); }, [loadBase]);

  const loadProject = useCallback(async () => {
    if (!organizationId || !projectId) {
      setSummary(null); setSites([]); setReports([]); setBudgetLines([]); setVariations([]); setProjectCosts([]); setBoqItems([]); setValuations([]);
      return;
    }
    const requests = await Promise.allSettled([
      apiRequest(`/projects/${projectId}/summary/`, { organizationId }),
      canSiteView ? apiRequest(`/projects/${projectId}/sites/`, { organizationId }) : Promise.resolve([]),
      apiRequest(`/projects/${projectId}/budget/`, { organizationId }),
      apiRequest(`/projects/${projectId}/variations/`, { organizationId }),
      apiRequest(`/projects/${projectId}/costs/`, { organizationId }),
      apiRequest(`/projects/${projectId}/boq/`, { organizationId }),
      apiRequest(`/projects/${projectId}/valuations/`, { organizationId }),
    ]);
    setSummary(requests[0].status === 'fulfilled' ? requests[0].value : null);
    setSites(requests[1].status === 'fulfilled' ? rowsFrom(requests[1].value) : []);
    setBudgetLines(requests[2].status === 'fulfilled' ? rowsFrom(requests[2].value) : []);
    setVariations(requests[3].status === 'fulfilled' ? rowsFrom(requests[3].value) : []);
    setProjectCosts(requests[4].status === 'fulfilled' ? rowsFrom(requests[4].value) : []);
    setBoqItems(requests[5].status === 'fulfilled' ? rowsFrom(requests[5].value?.items) : []);
    setValuations(requests[6].status === 'fulfilled' ? rowsFrom(requests[6].value) : []);
    if (canSiteView && requests[1].status === 'fulfilled') {
      const loadedSites = rowsFrom(requests[1].value);
      const activeSite = siteSelected && loadedSites.some((s) => String(s.id) === String(siteSelected)) ? siteSelected : String(loadedSites[0]?.id || '');
      setSiteSelected(activeSite);
      if (activeSite && canDiaryView) {
        const diaryResult = await apiRequest(`/project-sites/${activeSite}/daily-reports/`, { organizationId }).catch(() => []);
        setReports(rowsFrom(diaryResult));
      } else setReports([]);
    } else setReports([]);
  }, [organizationId, projectId, canSiteView, canDiaryView, siteSelected, refreshKey]);

  useEffect(() => { loadProject(); }, [loadProject]);

  const refresh = () => { setNotice(''); setError(''); setRefreshKey((v) => v + 1); };

  async function runAction(action, successMessage) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(successMessage); setRefreshKey((v) => v + 1); return true; }
    catch (e) { setError(e.message || 'The request could not be completed.'); return false; }
    finally { setBusy(false); }
  }

  async function saveProject(event) {
    event.preventDefault();
    const body = { ...projectDraft, client: projectDraft.client, start_date: projectDraft.start_date || null, end_date: projectDraft.end_date || null };
    await runAction(async () => {
      const saved = editingProject
        ? await apiRequest(`/projects/${projectId}/`, { method: 'PATCH', body, organizationId })
        : await apiRequest('/projects/', { method: 'POST', body, organizationId });
      if (!editingProject && saved?.id) setProjectId(String(saved.id));
      setProjectDraft({ code: '', name: '', client: '', status: 'planning', start_date: '', end_date: '', site_address: '', contract_value: '0', client_retention_percent: '0', notes: '' });
      setEditingProject(false);
    }, editingProject ? 'Project details updated.' : 'Project created.');
  }

  function beginEditProject() {
    if (!selectedProject) return;
    setProjectDraft({
      code: selectedProject.code || '', name: selectedProject.name || '', client: selectedProject.client || '',
      status: selectedProject.status || 'planning', start_date: selectedProject.start_date || '', end_date: selectedProject.end_date || '',
      site_address: selectedProject.site_address || '', contract_value: selectedProject.contract_value || '0',
      client_retention_percent: selectedProject.client_retention_percent || '0', notes: selectedProject.notes || '',
    });
    setEditingProject(true);
  }

  async function createSite(event) {
    event.preventDefault();
    const saved = await runAction(() => apiRequest(`/projects/${projectId}/sites/`, { method: 'POST', body: { ...siteDraft, start_date: siteDraft.start_date || null, expected_completion_date: siteDraft.expected_completion_date || null }, organizationId }), 'Project site created.');
    if (saved) setSiteDraft({ site_code: '', name: '', site_type: 'building', address: '', location_description: '', start_date: '', expected_completion_date: '' });
  }

  async function createDiary(event) {
    event.preventDefault();
    const body = { ...diaryDraft, workers_on_site: Number(diaryDraft.workers_on_site || 0), quantities_completed: linesToArray(diaryDraft.quantities_completed), materials_received: linesToArray(diaryDraft.materials_received), materials_used: linesToArray(diaryDraft.materials_used), equipment_present: linesToArray(diaryDraft.equipment_present) };
    const saved = await runAction(() => apiRequest(`/project-sites/${siteSelected}/daily-reports/`, { method: 'POST', body, organizationId }), 'Daily site report saved as a draft.');
    if (saved) setDiaryDraft((d) => ({ ...d, report_date: dateToday(), work_activities: '', work_progress: '', quantities_completed: '', materials_received: '', materials_used: '', equipment_present: '', delays_and_reasons: '', general_remarks: '' }));
  }

  async function addBudgetLine(event) {
    event.preventDefault();
    const saved = await runAction(() => apiRequest(`/projects/${projectId}/budget/`, { method: 'POST', body: budgetDraft, organizationId }), 'Budget line added.');
    if (saved) setBudgetDraft({ cost_type: 'materials', description: '', budget_amount: '' });
  }

  async function addBoqItem(event) {
    event.preventDefault();
    const saved = await runAction(() => apiRequest(`/projects/${projectId}/boq/`, { method: 'POST', body: boqDraft, organizationId }), 'BOQ item added.');
    if (saved) setBoqDraft({ section: '', item_no: '', description: '', unit: 'no', quantity: '', rate: '' });
  }

  async function createValuation(event) {
    event.preventDefault();
    const measurements = Object.fromEntries(Object.entries(valuationMeasurements).filter(([, value]) => String(value).trim() !== ''));
    if (!Object.keys(measurements).length) { setError('Enter a new quantity completed to date for at least one BOQ item.'); return; }
    const saved = await runAction(() => apiRequest(`/projects/${projectId}/valuations/`, { method: 'POST', organizationId, body: { measurements, valuation_date: valuationDate, description: valuationDescription, due_days: 14, post: false } }), 'Valuation recorded and its progress invoice left as a draft for review.');
    if (saved) { setValuationMeasurements({}); setValuationDescription(''); }
  }

  async function addVariation(event) {
    event.preventDefault();
    const saved = await runAction(() => apiRequest(`/projects/${projectId}/variations/`, { method: 'POST', body: variationDraft, organizationId }), 'Variation saved as a draft for approval.');
    if (saved) setVariationDraft({ description: '', amount: '' });
  }

  async function linkCost(event) {
    event.preventDefault();
    const saved = await runAction(() => apiRequest(`/projects/${projectId}/costs/`, { method: 'POST', body: { purchase_bill: costDraft.purchase_bill, budget_line: costDraft.budget_line || null }, organizationId }), 'Purchase bill linked to this project.');
    if (saved) setCostDraft({ purchase_bill: '', budget_line: '' });
  }

  async function createMaterialMovement(event) {
    event.preventDefault();
    const idempotencyKey = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `project-${projectId}-${Date.now()}`;
    const line = { item: materialDraft.item, quantity: materialDraft.quantity };
    if (materialDraft.movement_type === 'issue') line.from_store = materialDraft.store;
    else line.to_store = materialDraft.store;
    const saved = await runAction(async () => {
      const created = await apiRequest('/inventory/stock-movements/', { method: 'POST', organizationId, body: {
        movement_type: materialDraft.movement_type, movement_date: materialDraft.movement_date, idempotency_key: idempotencyKey,
        reference: selectedProject?.code || selectedProject?.name || 'Construction project',
        reason: materialDraft.reason, notes: `Project: ${selectedProject?.code || selectedProject?.name}. ${materialDraft.notes}`,
        lines: [line],
      } });
      if (created?.id) await apiRequest(`/inventory/stock-movements/${created.id}/post/`, { method: 'POST', organizationId });
    }, 'Stock movement posted. It is recorded in inventory; it does not automatically become a project financial cost.');
    if (saved) setMaterialDraft((d) => ({ ...d, quantity: '', notes: '' }));
  }

  async function reserveMaterial(event) {
    event.preventDefault();
    const saved = await runAction(() => apiRequest('/inventory/reservations/', { method: 'POST', organizationId, body: {
      item: reservationDraft.item, store: reservationDraft.store, quantity: reservationDraft.quantity,
      reference: selectedProject?.code || selectedProject?.name || 'Construction project',
    } }), 'Materials reserved for this project.');
    if (saved) setReservationDraft({ item: '', store: '', quantity: '' });
  }

  const projectStatusLabel = (status) => ({ planning: 'Planning', active: 'Active', on_hold: 'On hold', completed: 'Completed', cancelled: 'Cancelled' }[status] || status || '—');

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading construction workspace…</div>;
  if (!canProjectView) return <ErrorNote>Your organization role does not include construction project viewing permission.</ErrorNote>;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><h1 className="text-xl font-semibold text-slate-900">{title || 'Construction management'}</h1><p className="mt-1 text-sm text-slate-500">Manage projects, site progress, materials, budgets and project performance.</p><p className="mt-1 text-[11px] text-slate-400">Live organization records · tenant-scoped API requests</p></div>
        <div className="flex gap-2"><Button secondary onClick={refresh} disabled={busy}><RefreshCw size={14} /> Refresh</Button>{selectedProject && <span className="self-center text-xs text-slate-500">{selectedProject.code}</span>}</div>
      </div>
      <ErrorNote>{error}</ErrorNote>
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}
      <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
        {TABS.map((item) => { const Icon = item.icon; return <button key={item.id} type="button" onClick={() => setTab(item.id)} className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${tab === item.id ? 'bg-violet-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}><Icon size={14} />{item.label}</button>; })}
      </div>

      {tab !== 'projects' && !selectedProject ? <Empty>Create or select a construction project before using site progress, materials, cost control or project reports.</Empty> : <>
      {tab === 'projects' && <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
        <Panel title="Project register" description="Projects already registered in the selected organization." action={<span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800">{projects.length} projects</span>}>
          {projects.length ? <div className="space-y-2">{projects.map((p) => <button key={p.id} type="button" onClick={() => { setProjectId(String(p.id)); setEditingProject(false); }} className={`w-full rounded-lg border p-3 text-left transition ${String(projectId) === String(p.id) ? 'border-violet-300 bg-violet-50' : 'border-slate-200 hover:bg-slate-50'}`}><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold text-slate-900">{p.code} · {p.name}</span><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] text-slate-600">{projectStatusLabel(p.status)}</span></div><p className="mt-1 text-xs text-slate-500">{p.client_name || 'Client not returned'} · {money(p.contract_value, currency)}</p></button>)}</div> : <Empty>No construction projects yet. Create the first project using the form.</Empty>}
          {selectedProject && <div className="mt-4 flex flex-wrap gap-2"><Button secondary onClick={beginEditProject} disabled={!canProjectManage}>Edit selected project</Button><Button secondary onClick={() => setTab('reports')}>View project report</Button></div>}
        </Panel>
        <Panel title={editingProject ? 'Edit project' : 'Create project'} description="A project is linked to a customer contact and has its own contract value and dates.">
          {canProjectManage ? <form onSubmit={saveProject} className="grid gap-3 sm:grid-cols-2">
            <Field label="Project code"><Input required value={projectDraft.code} onChange={(e) => setProjectDraft({ ...projectDraft, code: e.target.value })} /></Field>
            <Field label="Project name"><Input required value={projectDraft.name} onChange={(e) => setProjectDraft({ ...projectDraft, name: e.target.value })} /></Field>
            <Field label="Customer"><Select required value={projectDraft.client} onChange={(e) => setProjectDraft({ ...projectDraft, client: e.target.value })}><option value="">Select customer</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.display_name || c.name || c.email || c.id}</option>)}</Select></Field>
            <Field label="Status"><Select value={projectDraft.status || 'planning'} onChange={(e) => setProjectDraft({ ...projectDraft, status: e.target.value })}><option value="planning">Planning</option><option value="active">Active</option><option value="on_hold">On hold</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></Select></Field>
            <Field label="Start date"><Input type="date" value={projectDraft.start_date} onChange={(e) => setProjectDraft({ ...projectDraft, start_date: e.target.value })} /></Field>
            <Field label="End date"><Input type="date" value={projectDraft.end_date} onChange={(e) => setProjectDraft({ ...projectDraft, end_date: e.target.value })} /></Field>
            <Field label="Contract value"><Input type="number" min="0" step="0.01" value={projectDraft.contract_value} onChange={(e) => setProjectDraft({ ...projectDraft, contract_value: e.target.value })} /></Field>
            <Field label="Client retention (%)"><Input type="number" min="0" max="100" step="0.01" value={projectDraft.client_retention_percent} onChange={(e) => setProjectDraft({ ...projectDraft, client_retention_percent: e.target.value })} /></Field>
            <Field label="Site address" className="sm:col-span-2"><Input value={projectDraft.site_address} onChange={(e) => setProjectDraft({ ...projectDraft, site_address: e.target.value })} /></Field>
            <Field label="Project notes" className="sm:col-span-2"><Textarea value={projectDraft.notes} onChange={(e) => setProjectDraft({ ...projectDraft, notes: e.target.value })} /></Field>
            <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={busy || !clients.length}><Save size={14} />{busy ? 'Saving…' : editingProject ? 'Save changes' : 'Create project'}</Button>{editingProject && <Button type="button" secondary onClick={() => setEditingProject(false)}>Cancel</Button>}</div>
            {!clients.length && <p className="text-xs text-amber-700 sm:col-span-2">Add a customer contact first; the project API requires a customer-role contact.</p>}
          </form> : <p className="text-sm text-slate-500">Your role can view projects but cannot create or edit them.</p>}
        </Panel>
      </div>}

      {tab === 'progress' && <div className="space-y-5">
        {!canSiteView && !canDiaryView ? <Empty>Your role does not include site or diary viewing permissions.</Empty> : <>
          <Panel title="Project sites" description="Create and manage physical work locations under the selected project." action={selectedProject && <span className="text-xs text-slate-500">{sites.length} sites</span>}>
            {sites.length > 0 && <div className="mb-4 flex flex-wrap gap-2">{sites.map((site) => <button key={site.id} type="button" onClick={() => setSiteSelected(String(site.id))} className={`rounded-lg border px-3 py-2 text-xs ${String(siteSelected) === String(site.id) ? 'border-violet-300 bg-violet-50 text-violet-800' : 'border-slate-200 text-slate-600'}`}>{site.site_code} · {site.name}</button>)}</div>}
            {sites.length === 0 && <Empty>No sites have been added to this project.</Empty>}
            {canSiteManage && <form onSubmit={createSite} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
              <Field label="Site code"><Input required value={siteDraft.site_code} onChange={(e) => setSiteDraft({ ...siteDraft, site_code: e.target.value })} /></Field>
              <Field label="Site name"><Input required value={siteDraft.name} onChange={(e) => setSiteDraft({ ...siteDraft, name: e.target.value })} /></Field>
              <Field label="Site type"><Select value={siteDraft.site_type} onChange={(e) => setSiteDraft({ ...siteDraft, site_type: e.target.value })}><option value="building">Building</option><option value="road">Road</option><option value="bridge">Bridge</option><option value="drainage">Drainage</option><option value="infrastructure">Infrastructure</option><option value="other">Other</option></Select></Field>
              <Field label="Address"><Input value={siteDraft.address} onChange={(e) => setSiteDraft({ ...siteDraft, address: e.target.value })} /></Field>
              <Field label="Start date"><Input type="date" value={siteDraft.start_date} onChange={(e) => setSiteDraft({ ...siteDraft, start_date: e.target.value })} /></Field>
              <Field label="Expected completion"><Input type="date" value={siteDraft.expected_completion_date} onChange={(e) => setSiteDraft({ ...siteDraft, expected_completion_date: e.target.value })} /></Field>
              <div className="sm:col-span-3"><Button type="submit" disabled={busy}><Plus size={14} /> Add site</Button></div>
            </form>}
          </Panel>
          {siteSelected && canDiaryView && <Panel title="Daily site reports" description="Draft reports can be edited. Submitted and approved reports are protected by the audited correction workflow." action={<span className="text-xs text-slate-500">{reports.length} reports</span>}>
            <Table columns={[
              { key: 'report_date', label: 'Date' }, { key: 'workers_on_site', label: 'Workers' },
              { key: 'work_progress', label: 'Progress notes' }, { key: 'status', label: 'Status' },
              { key: 'actions', label: 'Actions', render: (r) => <div className="flex flex-wrap gap-1">{r.status === 'draft' && canDiarySubmit && <button type="button" onClick={() => runAction(() => apiRequest(`/daily-reports/${r.id}/submit/`, { method: 'POST', organizationId }), 'Daily report submitted.')} className="rounded border border-slate-200 px-2 py-1 text-[10px]">Submit</button>}{r.status === 'submitted' && canDiaryApprove && <button type="button" onClick={() => runAction(() => apiRequest(`/daily-reports/${r.id}/approve/`, { method: 'POST', organizationId }), 'Daily report approved.')} className="rounded border border-slate-200 px-2 py-1 text-[10px]">Approve</button>}</div> },
            ]} rows={reports} empty="No daily reports for the selected site." />
            {canDiaryPrepare && <form onSubmit={createDiary} className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <Field label="Report date"><Input type="date" required value={diaryDraft.report_date} onChange={(e) => setDiaryDraft({ ...diaryDraft, report_date: e.target.value })} /></Field>
              <Field label="Weather"><Input value={diaryDraft.weather} onChange={(e) => setDiaryDraft({ ...diaryDraft, weather: e.target.value })} /></Field>
              <Field label="Workers on site"><Input type="number" min="0" value={diaryDraft.workers_on_site} onChange={(e) => setDiaryDraft({ ...diaryDraft, workers_on_site: e.target.value })} /></Field>
              <Field label="Working conditions"><Input value={diaryDraft.working_conditions} onChange={(e) => setDiaryDraft({ ...diaryDraft, working_conditions: e.target.value })} /></Field>
              <Field label="Activities carried out" className="sm:col-span-2"><Textarea value={diaryDraft.work_activities} onChange={(e) => setDiaryDraft({ ...diaryDraft, work_activities: e.target.value })} /></Field>
              <Field label="Progress achieved" className="sm:col-span-2"><Textarea value={diaryDraft.work_progress} onChange={(e) => setDiaryDraft({ ...diaryDraft, work_progress: e.target.value })} /></Field>
              <Field label="Quantities completed (one per line)"><Textarea value={diaryDraft.quantities_completed} onChange={(e) => setDiaryDraft({ ...diaryDraft, quantities_completed: e.target.value })} /></Field>
              <Field label="Materials received (one per line)"><Textarea value={diaryDraft.materials_received} onChange={(e) => setDiaryDraft({ ...diaryDraft, materials_received: e.target.value })} /></Field>
              <Field label="Materials used (one per line)"><Textarea value={diaryDraft.materials_used} onChange={(e) => setDiaryDraft({ ...diaryDraft, materials_used: e.target.value })} /></Field>
              <Field label="Equipment present (one per line)"><Textarea value={diaryDraft.equipment_present} onChange={(e) => setDiaryDraft({ ...diaryDraft, equipment_present: e.target.value })} /></Field>
              <Field label="Delays and reasons"><Textarea value={diaryDraft.delays_and_reasons} onChange={(e) => setDiaryDraft({ ...diaryDraft, delays_and_reasons: e.target.value })} /></Field>
              <Field label="Site instructions"><Textarea value={diaryDraft.site_instructions} onChange={(e) => setDiaryDraft({ ...diaryDraft, site_instructions: e.target.value })} /></Field>
              <Field label="Safety observations"><Textarea value={diaryDraft.safety_observations} onChange={(e) => setDiaryDraft({ ...diaryDraft, safety_observations: e.target.value })} /></Field>
              <Field label="Safety incidents (record only)"><Textarea value={diaryDraft.safety_incidents} onChange={(e) => setDiaryDraft({ ...diaryDraft, safety_incidents: e.target.value })} /></Field>
              <Field label="General remarks" className="sm:col-span-2"><Textarea value={diaryDraft.general_remarks} onChange={(e) => setDiaryDraft({ ...diaryDraft, general_remarks: e.target.value })} /></Field>
              <div className="sm:col-span-2"><Button type="submit" disabled={busy}><Plus size={14} /> Save daily report draft</Button></div>
            </form>}
          </Panel>}
          <Panel title="Bill of quantities and measured progress" description="Enter cumulative quantities completed. A valuation creates a draft progress invoice for review; it does not post it automatically.">
            {canProjectManage && <form onSubmit={addBoqItem} className="mb-4 grid gap-2 border-b border-slate-100 pb-4 sm:grid-cols-3">
              <Field label="Section"><Input value={boqDraft.section} onChange={(e) => setBoqDraft({ ...boqDraft, section: e.target.value })} /></Field>
              <Field label="Item number"><Input required value={boqDraft.item_no} onChange={(e) => setBoqDraft({ ...boqDraft, item_no: e.target.value })} /></Field>
              <Field label="Description"><Input required value={boqDraft.description} onChange={(e) => setBoqDraft({ ...boqDraft, description: e.target.value })} /></Field>
              <Field label="Unit (e.g. m3, m2, no)"><Input required value={boqDraft.unit} onChange={(e) => setBoqDraft({ ...boqDraft, unit: e.target.value })} /></Field>
              <Field label="Contract quantity"><Input required type="number" min="0.001" step="0.001" value={boqDraft.quantity} onChange={(e) => setBoqDraft({ ...boqDraft, quantity: e.target.value })} /></Field>
              <Field label="Rate"><Input required type="number" min="0" step="0.01" value={boqDraft.rate} onChange={(e) => setBoqDraft({ ...boqDraft, rate: e.target.value })} /></Field>
              <div className="sm:col-span-3"><Button type="submit" disabled={busy}><Plus size={14} /> Add BOQ item</Button></div>
            </form>}
            {boqItems.length ? <form onSubmit={createValuation}>
              <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-3 py-2">Item</th><th className="px-3 py-2">Description</th><th className="px-3 py-2">Contract qty</th><th className="px-3 py-2">Previously done</th><th className="px-3 py-2">New cumulative qty</th></tr></thead><tbody className="divide-y divide-slate-100">{boqItems.map((item) => <tr key={item.id}><td className="px-3 py-2">{item.item_no}</td><td className="px-3 py-2">{item.description}</td><td className="px-3 py-2">{item.quantity} {item.unit}</td><td className="px-3 py-2">{item.quantity_done}</td><td className="px-3 py-2"><Input type="number" min={item.quantity_done || '0'} max={item.quantity} step="0.001" placeholder={String(item.quantity_done || '0')} value={valuationMeasurements[item.id] || ''} onChange={(e) => setValuationMeasurements((current) => ({ ...current, [item.id]: e.target.value }))} /></td></tr>)}</tbody></table></div>
              {canRecordProjectMoney ? <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto]"><Field label="Valuation date"><Input type="date" required value={valuationDate} onChange={(e) => setValuationDate(e.target.value)} /></Field><Field label="Description"><Input value={valuationDescription} onChange={(e) => setValuationDescription(e.target.value)} placeholder="Interim valuation / work measured" /></Field><div className="self-end"><Button type="submit" disabled={busy}><Save size={14} /> Record valuation</Button></div></div> : <p className="mt-3 text-xs text-slate-500">Your role can view BOQ progress but does not have permission to record a financial valuation.</p>}
            </form> : <Empty>Add BOQ items to record measured work progress.</Empty>}
            <div className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-3 text-xs font-semibold text-slate-800">Valuation history</h3><Table columns={[{ key: 'number', label: 'No.' }, { key: 'valuation_date', label: 'Date' }, { key: 'work_done_to_date', label: 'Work done to date', render: (r) => money(r.work_done_to_date, currency) }, { key: 'amount', label: 'This valuation', render: (r) => money(r.amount, currency) }, { key: 'invoice_number', label: 'Progress invoice' }]} rows={valuations} empty="No valuations have been recorded." /></div>
          </Panel>
        </>}
      </div>}

      {tab === 'materials' && <div className="space-y-5">
        {!canViewMaterials ? <Empty>Your role does not include inventory item, store or stock viewing permission.</Empty> : <>
          <div className="grid gap-3 sm:grid-cols-3"><Stat label="Inventory items" value={canItemView ? items.length : 'Restricted'} /><Stat label="Stores available" value={canStoreView ? stores.length : 'Restricted'} /><Stat label="Stock balance rows" value={canStockView ? balances.length : 'Restricted'} /></div>
          {canStockView ? <Panel title="Stock balances" description="Live inventory balances. Select a project reference when reserving or issuing materials.">
            <Table columns={[{ key: 'sku', label: 'SKU' }, { key: 'item', label: 'Item ID' }, { key: 'store_code', label: 'Store' }, { key: 'on_hand', label: 'On hand' }, { key: 'reserved', label: 'Reserved' }, { key: 'available', label: 'Available' }]} rows={balances} />
          </Panel> : <Empty>Your role can view some inventory records but does not include stock balance viewing.</Empty>}
          <div className="grid gap-5 xl:grid-cols-2">
            {canStockMove && canItemView && canStoreView && <Panel title="Receive or issue materials" description="Creates and posts a stock movement in the existing inventory ledger.">
              <form onSubmit={createMaterialMovement} className="grid gap-3 sm:grid-cols-2">
                <Field label="Movement"><Select value={materialDraft.movement_type} onChange={(e) => setMaterialDraft({ ...materialDraft, movement_type: e.target.value })}><option value="issue">Issue to project</option><option value="receipt">Receive into store</option></Select></Field>
                <Field label="Date"><Input type="date" required value={materialDraft.movement_date} onChange={(e) => setMaterialDraft({ ...materialDraft, movement_date: e.target.value })} /></Field>
                <Field label="Material"><Select required value={materialDraft.item} onChange={(e) => setMaterialDraft({ ...materialDraft, item: e.target.value })}><option value="">Select item</option>{items.map((i) => <option key={i.id} value={i.id}>{i.sku} · {i.name}</option>)}</Select></Field>
                <Field label="Store"><Select required value={materialDraft.store} onChange={(e) => setMaterialDraft({ ...materialDraft, store: e.target.value })}><option value="">Select store</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</Select></Field>
                <Field label="Quantity"><Input required type="number" min="0.000001" step="0.000001" value={materialDraft.quantity} onChange={(e) => setMaterialDraft({ ...materialDraft, quantity: e.target.value })} /></Field>
                <Field label="Reason"><Input value={materialDraft.reason} onChange={(e) => setMaterialDraft({ ...materialDraft, reason: e.target.value })} /></Field>
                <Field label="Notes" className="sm:col-span-2"><Textarea value={materialDraft.notes} onChange={(e) => setMaterialDraft({ ...materialDraft, notes: e.target.value })} /></Field>
                <div className="sm:col-span-2"><Button type="submit" disabled={busy || !items.length || !stores.length}><Truck size={14} /> Create and post movement</Button></div>
              </form>
            </Panel>}
            {canStockReserve && canItemView && canStoreView && <Panel title="Reserve materials" description="Places an inventory reservation with the selected project's code as the reference.">
              <form onSubmit={reserveMaterial} className="grid gap-3">
                <Field label="Material"><Select required value={reservationDraft.item} onChange={(e) => setReservationDraft({ ...reservationDraft, item: e.target.value })}><option value="">Select item</option>{items.map((i) => <option key={i.id} value={i.id}>{i.sku} · {i.name}</option>)}</Select></Field>
                <Field label="Store"><Select required value={reservationDraft.store} onChange={(e) => setReservationDraft({ ...reservationDraft, store: e.target.value })}><option value="">Select store</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</Select></Field>
                <Field label="Quantity"><Input required type="number" min="0.000001" step="0.000001" value={reservationDraft.quantity} onChange={(e) => setReservationDraft({ ...reservationDraft, quantity: e.target.value })} /></Field>
                <Button type="submit" disabled={busy}><Plus size={14} /> Reserve stock</Button>
              </form>
            </Panel>}
          </div>
          {canStockView && <Panel title="Project reservations" description="Reservations are identified by the project code in their reference.">
            <Table columns={[{ key: 'item_sku', label: 'SKU' }, { key: 'store_code', label: 'Store' }, { key: 'quantity', label: 'Quantity' }, { key: 'reference', label: 'Reference' }, { key: 'status', label: 'Status' }, { key: 'actions', label: 'Action', render: (r) => r.status === 'active' && canStockReserve ? <button type="button" onClick={() => runAction(() => apiRequest(`/inventory/reservations/${r.id}/release/`, { method: 'POST', organizationId }), 'Stock reservation released.')} className="rounded border border-slate-200 px-2 py-1 text-[10px]">Release</button> : '—' }]} rows={reservations.filter((r) => String(r.reference || '').includes(selectedProject?.code || ''))} />
          </Panel>}
          {canStockView && <Panel title="Recent stock movements" description="The project code is stored as the movement reference and in its notes.">
            <Table columns={[{ key: 'movement_date', label: 'Date' }, { key: 'movement_type', label: 'Type' }, { key: 'reference', label: 'Reference' }, { key: 'reason', label: 'Reason' }, { key: 'status', label: 'Status' }]} rows={movements.filter((m) => String(m.reference || '').includes(selectedProject?.code || '')).slice(0, 20)} />
          </Panel>}
          {(canStockMove || canStockReserve) && (!canItemView || !canStoreView) && <p className="text-xs text-amber-700">Your role can perform some stock actions, but viewing both inventory items and stores is required to select materials here. Ask an organization administrator to grant the relevant catalogue permissions.</p>}
          <p className="text-[11px] text-amber-700">Important: inventory issues and reservations update stock records only. They are not automatically valued or posted as project costs. Use the Cost Control tab to link posted purchase bills to project budgets.</p>
        </>}
      </div>}

      {tab === 'costs' && <div className="space-y-5">
        {summary && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Approved project budget" value={money(summary.costs?.budget_total, currency)} /><Stat label="Actual posted costs" value={money(summary.costs?.cost_to_date, currency)} /><Stat label="Pending costs" value={money(summary.costs?.pending_costs, currency)} /><Stat label="Budget remaining" value={money(summary.costs?.budget_remaining, currency)} /></div>}
        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title="Budget lines" description="Create project budget categories and compare them with posted and pending bills.">
            {canProjectManage && <form onSubmit={addBudgetLine} className="mb-4 grid gap-2 border-b border-slate-100 pb-4 sm:grid-cols-3">
              <Field label="Cost type"><Select value={budgetDraft.cost_type} onChange={(e) => setBudgetDraft({ ...budgetDraft, cost_type: e.target.value })}>{COST_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
              <Field label="Description"><Input required value={budgetDraft.description} onChange={(e) => setBudgetDraft({ ...budgetDraft, description: e.target.value })} /></Field>
              <Field label="Budget amount"><Input required type="number" min="0" step="0.01" value={budgetDraft.budget_amount} onChange={(e) => setBudgetDraft({ ...budgetDraft, budget_amount: e.target.value })} /></Field>
              <div className="sm:col-span-3"><Button type="submit" disabled={busy}><Plus size={14} /> Add budget line</Button></div>
            </form>}
            <Table columns={[{ key: 'cost_type', label: 'Type' }, { key: 'description', label: 'Description' }, { key: 'budget', label: 'Budget', render: (r) => money(r.budget, currency) }, { key: 'actual', label: 'Actual', render: (r) => money(r.actual, currency) }, { key: 'pending', label: 'Pending', render: (r) => money(r.pending, currency) }, { key: 'remaining', label: 'Remaining', render: (r) => money(r.remaining, currency) }]} rows={summary?.budget_lines || []} />
          </Panel>
          <Panel title="Link purchase bills" description="Only purchase bills linked here contribute to this project's actual or pending cost report.">
            {canProjectManage && <form onSubmit={linkCost} className="grid gap-3">
              <Field label="Purchase bill"><Select required value={costDraft.purchase_bill} onChange={(e) => setCostDraft({ ...costDraft, purchase_bill: e.target.value })}><option value="">Select purchase bill</option>{purchaseBills.filter((b) => !projectCosts.some((c) => String(c.purchase_bill) === String(b.id))).map((b) => <option key={b.id} value={b.id}>{b.number} · {b.status} · {money(b.subtotal, currency)}</option>)}</Select></Field>
              <Field label="Budget line (optional)"><Select value={costDraft.budget_line} onChange={(e) => setCostDraft({ ...costDraft, budget_line: e.target.value })}><option value="">Unallocated project cost</option>{budgetLines.map((b) => <option key={b.id} value={b.id}>{b.description}</option>)}</Select></Field>
              <Button type="submit" disabled={busy || !purchaseBills.length}><Plus size={14} /> Link bill to project</Button>
            </form>}
            <div className="mt-4"><Table columns={[{ key: 'number', label: 'Bill' }, { key: 'status', label: 'Status' }, { key: 'amount', label: 'Bill subtotal', render: (r) => r.amount }, { key: 'budget_line', label: 'Budget line', render: (r) => budgetLines.find((b) => String(b.id) === String(r.budget_line))?.description || 'Unallocated' }]} rows={projectCosts} empty="No purchase bills linked to this project." /></div>
          </Panel>
        </div>
        <Panel title="Contract variations" description="Variations change the effective contract value only after approval.">
          {canProjectManage && <form onSubmit={addVariation} className="mb-4 grid gap-3 border-b border-slate-100 pb-4 sm:grid-cols-[1fr_180px_auto]"><Field label="Description"><Input required value={variationDraft.description} onChange={(e) => setVariationDraft({ ...variationDraft, description: e.target.value })} /></Field><Field label="Amount (negative for omission)"><Input required type="number" step="0.01" value={variationDraft.amount} onChange={(e) => setVariationDraft({ ...variationDraft, amount: e.target.value })} /></Field><div className="self-end"><Button type="submit" disabled={busy}><Plus size={14} /> Add variation</Button></div></form>}
          <Table columns={[{ key: 'description', label: 'Description' }, { key: 'amount', label: 'Amount', render: (r) => money(r.amount, currency) }, { key: 'status', label: 'Status' }, { key: 'actions', label: 'Decision', render: (r) => r.status === 'draft' && canProjectManage ? <div className="flex gap-1"><button type="button" onClick={() => runAction(() => apiRequest(`/variations/${r.id}/approve/`, { method: 'POST', organizationId, body: { date: dateToday() } }), 'Variation approved.')} className="rounded border border-emerald-200 px-2 py-1 text-[10px] text-emerald-700">Approve</button><button type="button" onClick={() => runAction(() => apiRequest(`/variations/${r.id}/reject/`, { method: 'POST', organizationId, body: { date: dateToday() } }), 'Variation rejected.')} className="rounded border border-rose-200 px-2 py-1 text-[10px] text-rose-700">Reject</button></div> : '—' }]} rows={variations} />
        </Panel>
      </div>}

      {tab === 'reports' && <div className="space-y-5">
        {!summary ? <Empty>The project summary report could not be loaded. Check your project reporting permission.</Empty> : <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Current contract value" value={money(summary.contract?.current_value, currency)} hint={`Original ${money(summary.contract?.original_value, currency)}`} /><Stat label="Billed to date" value={money(summary.contract?.billed_to_date, currency)} hint={`Left to bill ${money(summary.contract?.left_to_bill, currency)}`} /><Stat label="Received from client" value={money(summary.contract?.received_from_client, currency)} hint={`Client owes ${money(summary.contract?.client_owes, currency)}`} /><Stat label="Profit to date" value={money(summary.profit?.profit_to_date, currency)} hint={`Expected margin ${money(summary.profit?.expected_margin, currency)}`} /></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="BOQ value" value={money(summary.bill_of_quantities?.total, currency)} /><Stat label="Measured work completed" value={money(summary.bill_of_quantities?.work_done_to_date, currency)} /><Stat label="BOQ completion" value={`${summary.bill_of_quantities?.percent_complete || '0.00'}%`} /><Stat label="Budget consumed" value={money(summary.costs?.cost_to_date, currency)} hint={`${summary.lines_over_budget || 0} lines over budget`} /></div>
          <Panel title="Contract and cost summary" description="Figures are returned by the existing construction project summary service.">
            <Table columns={[{ key: 'label', label: 'Measure' }, { key: 'value', label: 'Amount' }]} rows={[
              { label: 'Approved variations', value: money(summary.contract?.approved_variations, currency) },
              { label: 'Draft billing', value: money(summary.contract?.draft_billing, currency) },
              { label: 'Billing committed', value: money(summary.contract?.billing_committed_to_date, currency) },
              { label: 'Client retention held', value: money(summary.contract?.retention_held_by_client, currency) },
              { label: 'Total budget', value: money(summary.costs?.budget_total, currency) },
              { label: 'Posted project costs', value: money(summary.costs?.cost_to_date, currency) },
              { label: 'Pending project costs', value: money(summary.costs?.pending_costs, currency) },
              { label: 'Subcontracts committed', value: money(summary.costs?.subcontracts_committed, currency) },
              { label: 'Subcontract claims', value: money(summary.costs?.subcontracts_claimed, currency) },
              { label: 'Retention held from subcontractors', value: money(summary.costs?.retention_held_from_subcontractors, currency) },
            ]} />
          </Panel>
          <div className="flex flex-wrap gap-2"><Button secondary onClick={() => window.print()}>Print / Save PDF</Button><Button secondary onClick={() => {
            const rows = [['Measure', 'Value'], ['Contract value', summary.contract?.current_value], ['Billed to date', summary.contract?.billed_to_date], ['Received from client', summary.contract?.received_from_client], ['Client owes', summary.contract?.client_owes], ['Budget', summary.costs?.budget_total], ['Posted costs', summary.costs?.cost_to_date], ['Pending costs', summary.costs?.pending_costs], ['Profit to date', summary.profit?.profit_to_date], ['BOQ completion (%)', summary.bill_of_quantities?.percent_complete]];
            const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            const link = document.createElement('a'); link.href = url; link.download = `${selectedProject?.code || 'project'}-report.csv`; link.click(); URL.revokeObjectURL(url);
          }}>Export report CSV</Button></div>
          <p className="text-[11px] text-slate-500">Project profit and cost figures follow the existing report service: posted purchase bills linked to this project are counted as actual costs; draft linked bills are pending. Inventory issues are not financially valued by this report.</p>
        </>}
      </div>}
      </>}
    </div>
  );
}