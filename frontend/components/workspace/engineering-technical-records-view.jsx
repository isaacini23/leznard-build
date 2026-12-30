'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Plus, RefreshCw } from 'lucide-react';
import { apiRequest } from '../../lib/api';

const EMPTY = {
  earthworks: { site: '', road_section: '', code: '', activity: 'excavation', material_classification: '', start_chainage_m: '', end_chainage_m: '', quantity_m3: '', moisture_content_pct: '', compaction_pct: '', test_reference: '', status: 'planned', remarks: '' },
  pavement: { site: '', road_section: '', code: '', layer_type: 'subbase', material: '', start_chainage_m: '', end_chainage_m: '', thickness_mm: '', width_m: '', compaction_pct: '', test_reference: '', status: 'planned', remarks: '' },
  bridges: { site: '', engineering_location: '', code: '', name: '', bridge_type: 'beam', foundation_type: '', superstructure_type: '', span_count: '1', total_length_m: '', deck_width_m: '', chainage_m: '', status: 'planned', remarks: '' },
  drainage: { site: '', road_section: '', engineering_location: '', code: '', drainage_type: 'side_drain', material: '', flow_direction: '', start_chainage_m: '', end_chainage_m: '', length_m: '', width_mm: '', depth_mm: '', diameter_mm: '', invert_level_in_m: '', invert_level_out_m: '', status: 'planned', remarks: '' },
};

const CONFIG = {
  earthworks: {
    title: 'Earthworks', endpoint: 'earthworks',
    fields: [
      ['site', 'Project site', 'site'], ['code', 'Record code', 'text', null, true], ['activity', 'Activity', 'select', ['clearing','excavation','embankment','filling','subgrade','compaction','haulage','disposal'], true],
      ['material_classification', 'Material classification'], ['road_section', 'Road section', 'road'], ['start_chainage_m', 'Start chainage (m)', 'number'], ['end_chainage_m', 'End chainage (m)', 'number'],
      ['quantity_m3', 'Measured quantity (m³)', 'number', null, true], ['moisture_content_pct', 'Moisture content (%)', 'number'], ['compaction_pct', 'Compaction (%)', 'number'], ['test_reference', 'Test reference'], ['status', 'Status', 'status'], ['remarks', 'Remarks', 'textarea'],
    ],
  },
  pavement: {
    title: 'Pavement layers', endpoint: 'pavement-layers',
    fields: [
      ['site', 'Project site', 'site'], ['code', 'Record code', 'text', null, true], ['layer_type', 'Layer', 'select', ['formation','subgrade','selected_fill','subbase','base','binder','surface','shoulder'], true],
      ['material', 'Material', 'text', null, true], ['road_section', 'Road section', 'road', null, true], ['start_chainage_m', 'Start chainage (m)', 'number', null, true], ['end_chainage_m', 'End chainage (m)', 'number', null, true],
      ['thickness_mm', 'Layer thickness (mm)', 'number', null, true], ['width_m', 'Layer width (m)', 'number', null, true], ['compaction_pct', 'Compaction (%)', 'number'], ['test_reference', 'Test reference'], ['status', 'Status', 'status'], ['remarks', 'Remarks', 'textarea'],
    ],
  },
  bridges: {
    title: 'Bridges and structures', endpoint: 'bridges',
    fields: [
      ['site', 'Project site', 'site'], ['code', 'Structure code', 'text', null, true], ['name', 'Structure name', 'text', null, true], ['bridge_type', 'Bridge type', 'select', ['beam','slab','box_girder','arch','suspension','pedestrian','other'], true],
      ['engineering_location', 'Engineering location', 'location'], ['foundation_type', 'Foundation', 'select', ['spread','pile','caisson','other']], ['superstructure_type', 'Superstructure type'],
      ['span_count', 'Number of spans', 'number', null, true], ['total_length_m', 'Total length (m)', 'number', null, true], ['deck_width_m', 'Deck width (m)', 'number'], ['chainage_m', 'Chainage (m)', 'number'], ['status', 'Status', 'status'], ['remarks', 'Remarks', 'textarea'],
    ],
  },
  drainage: {
    title: 'Drainage and culverts', endpoint: 'drainage',
    fields: [
      ['site', 'Project site', 'site'], ['code', 'Asset code', 'text', null, true], ['drainage_type', 'Drainage type', 'select', ['side_drain','culvert','box_culvert','pipe_culvert','channel','catchpit','manhole','outfall'], true],
      ['road_section', 'Road section', 'road'], ['engineering_location', 'Engineering location', 'location'], ['material', 'Material'],
      ['flow_direction', 'Flow direction', 'select', ['left','right','both','cross','longitudinal']],
      ['start_chainage_m', 'Start chainage (m)', 'number'], ['end_chainage_m', 'End chainage (m)', 'number'], ['length_m', 'Length (m)', 'number'],
      ['width_mm', 'Width (mm)', 'number'], ['depth_mm', 'Depth (mm)', 'number'], ['diameter_mm', 'Diameter (mm)', 'number'],
      ['invert_level_in_m', 'Inlet invert level (m)', 'number'], ['invert_level_out_m', 'Outlet invert level (m)', 'number'], ['status', 'Status', 'status'], ['remarks', 'Remarks', 'textarea'],
    ],
  },
};

const STATUS = ['planned','in_progress','completed','on_hold','rejected'];
const label = (value) => String(value || '—').replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const rows = (value) => Array.isArray(value) ? value : (value?.results || value?.items || []);

function Field({ field, form, setForm, sites, sections, locations }) {
  const [key, title, type = 'text', options, required] = field;
  const value = form[key] ?? '';
  let choices = null;
  if (type === 'select') choices = (options || []).map((v) => ({ value: v, label: label(v) }));
  if (type === 'status') choices = STATUS.map((v) => ({ value: v, label: label(v) }));
  if (type === 'road') choices = sections.map((v) => ({ value: v.id, label: `${v.code} · ${v.name}` }));
  if (type === 'location') choices = locations.map((v) => ({ value: v.id, label: `${v.code} · ${v.name}` }));
  if (key === 'site') choices = sites.map((v) => ({ value: v.id, label: `${v.site_code} · ${v.name}` }));
  const base = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100';
  const update = (next) => setForm((old) => ({ ...old, [key]: next }));
  return <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-slate-600">{title}{required ? ' *' : ''}</span>
    {type === 'textarea'
      ? <textarea className={base} rows={2} value={value} onChange={(e) => update(e.target.value)} />
      : choices
        ? <select className={base} required={!!required} value={value} onChange={(e) => update(e.target.value)}><option value="">Select…</option>{choices.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        : <input className={base} type={type === 'number' ? 'number' : 'text'} step={type === 'number' ? (key === 'span_count' ? '1' : '0.001') : undefined} min={type === 'number' ? (key === 'span_count' ? '1' : '0') : undefined} required={!!required} value={value} onChange={(e) => update(e.target.value)} />}
  </label>;
}

function RecordTable({ title, data, columns, onEdit }) {
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
    <div className="border-b border-slate-100 px-4 py-3"><h3 className="text-sm font-semibold text-slate-800">{title}</h3></div>
    {data.length ? <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{columns.map((c) => <th key={c.key} className="px-3 py-2.5">{c.label}</th>)}{onEdit && <th className="px-3 py-2.5">Action</th>}</tr></thead><tbody className="divide-y divide-slate-100">{data.map((item) => <tr key={item.id}>{columns.map((c) => <td key={c.key} className="px-3 py-2.5 text-slate-700">{c.render ? c.render(item) : (item[c.key] ?? '—')}</td>)}{onEdit && <td className="px-3 py-2.5"><button type="button" onClick={() => onEdit(item)} className="font-medium text-violet-700 hover:underline">Edit</button></td>}</tr>)}</tbody></table></div> : <p className="px-4 py-6 text-xs text-slate-400">No records have been added yet.</p>}
  </section>;
}

export default function EngineeringTechnicalRecordsView({ organizationId, permissions = [], title = 'Engineering records' }) {
  const can = (code) => permissions.includes('*') || permissions.includes(code);
  const canView = can('construction.project.view') && can('construction.engineering.structure.view');
  const canManage = can('construction.engineering.structure.manage');
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState('');
  const [sites, setSites] = useState([]);
  const [sections, setSections] = useState([]);
  const [locations, setLocations] = useState([]);
  const [records, setRecords] = useState({ earthworks: [], pavement: [], bridges: [], drainage: [], wbs: [], packages: [], alignments: [] });
  const [forms, setForms] = useState(EMPTY);
  const [tab, setTab] = useState('earthworks');
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const loadProjects = useCallback(async () => {
    const result = await apiRequest('/projects/', { organizationId });
    const list = rows(result);
    setProjects(list);
    setProjectId((current) => (current && list.some((p) => p.id === current) ? current : (list[0]?.id || '')));
  }, [organizationId]);

  const loadProjectData = useCallback(async () => {
    if (!projectId) { setRecords({ earthworks: [], pavement: [], bridges: [], drainage: [], wbs: [], packages: [], alignments: [] }); return; }
    const base = `/projects/${projectId}`;
    const paths = [
      ['earthworks', `${base}/earthworks/`], ['pavement', `${base}/pavement-layers/`],
      ['bridges', `${base}/bridges/`], ['drainage', `${base}/drainage/`],
      ['wbs', `${base}/wbs/`], ['packages', `${base}/work-packages/`],
      ['alignments', `${base}/road-alignments/`], ['sites', `${base}/sites/`],
      ['locations', `${base}/engineering-locations/`],
    ];
    const results = await Promise.allSettled(paths.map(([, path]) => apiRequest(path, { organizationId })));
    const values = Object.fromEntries(paths.map(([key], i) => [key, results[i].status === 'fulfilled' ? rows(results[i].value) : []]));
    setRecords((old) => ({ ...old, ...Object.fromEntries(Object.entries(values).filter(([k]) => k !== 'sites' && k !== 'locations')) }));
    setSites(values.sites);
    setLocations(values.locations);
    const alignmentSections = await Promise.allSettled(values.alignments.map((a) => apiRequest(`/road-alignments/${a.id}/sections/`, { organizationId })));
    setSections(alignmentSections.flatMap((r) => r.status === 'fulfilled' ? rows(r.value) : []));
    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length) setError('Some engineering lists could not be loaded. Check your role permissions and try refreshing.');
  }, [organizationId, projectId]);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    loadProjects().catch((e) => { if (active) setError(e.message || 'Could not load projects.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadProjects, refreshKey]);

  useEffect(() => {
    let active = true;
    setError('');
    loadProjectData().catch((e) => { if (active) setError(e.message || 'Could not load engineering records.'); });
    return () => { active = false; };
  }, [loadProjectData, refreshKey]);

  const selectedProject = useMemo(() => projects.find((p) => p.id === projectId), [projects, projectId]);
  const submit = async (event) => {
    event.preventDefault();
    if (!canManage || !projectId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const payload = Object.fromEntries(CONFIG[tab].fields
        .map((field) => [field[0], forms[tab][field[0]]])
        .filter(([, value]) => value !== '' && value !== undefined && value !== null));
      const path = editingId
        ? `/${CONFIG[tab].endpoint}/${editingId}/`
        : `/projects/${projectId}/${CONFIG[tab].endpoint}/`;
      await apiRequest(path, { method: editingId ? 'PATCH' : 'POST', body: payload, organizationId });
      setForms((old) => ({ ...old, [tab]: { ...EMPTY[tab] } }));
      setNotice(`${CONFIG[tab].title} record ${editingId ? 'updated' : 'created'}.`);
      setEditingId('');
      setRefreshKey((v) => v + 1);
    } catch (e) { setError(e.message || 'The record could not be saved.'); }
    finally { setBusy(false); }
  };

  const startEdit = (key, record) => {
    setTab(key);
    setEditingId(record.id);
    setForms((old) => ({ ...old, [key]: { ...EMPTY[key], ...Object.fromEntries(CONFIG[key].fields.map((field) => [field[0], record[field[0]] ?? ''])) } }));
    setError('');
    setNotice('');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const cancelEdit = () => {
    setEditingId('');
    setForms((old) => ({ ...old, [tab]: { ...EMPTY[tab] } }));
  };

  if (!canView) return <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Your role does not have permission to view engineering records.</div>;
  const config = CONFIG[tab];
  return <div className="space-y-5">
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div><h1 className="text-xl font-semibold text-slate-900">{title}</h1><p className="mt-1 text-sm text-slate-500">Civil engineering technical registers linked to project sites, road sections and chainage.</p></div>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Construction project" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">Select project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select>
        <button type="button" onClick={() => setRefreshKey((v) => v + 1)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"><RefreshCw size={14} /> Refresh</button>
      </div>
    </div>
    {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"><AlertCircle className="mr-1 inline" size={14} />{error}</div>}
    {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"><CheckCircle2 className="mr-1 inline" size={14} />{notice}</div>}
    {loading ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading construction projects…</div> : !projects.length ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Create a construction project before adding engineering records.</div> : !selectedProject ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Select a project to continue.</div> : <>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="text-sm font-semibold text-slate-800">{selectedProject.code} · {selectedProject.name}</div><p className="mt-1 text-xs text-slate-500">Existing structure: {records.wbs.length} WBS items · {records.packages.length} work packages · {records.alignments.length} road alignments · {sections.length} road sections</p></div>
      <div className="flex flex-wrap gap-2">{Object.keys(CONFIG).map((key) => <button key={key} type="button" onClick={() => { setTab(key); setEditingId(''); }} className={`rounded-lg px-3 py-2 text-xs font-medium ${tab === key ? 'bg-violet-700 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{CONFIG[key].title}</button>)}</div>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-4"><h2 className="text-sm font-semibold text-slate-900">{editingId ? 'Edit' : 'Add'} {config.title.toLowerCase()} record</h2><p className="mt-1 text-xs text-slate-500">All measurements are stored against the selected project. Road chainage is in metres.</p></div>
        {canManage ? <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {config.fields.map((field) => <Field key={field[0]} field={field} form={forms[tab]} setForm={(fn) => setForms((old) => ({ ...old, [tab]: typeof fn === 'function' ? fn(old[tab]) : fn }))} sites={sites} sections={sections} locations={locations} />)}
          <div className="flex items-end"><div className="flex gap-2"><button disabled={busy} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"><Plus size={14} />{busy ? 'Saving…' : editingId ? 'Update record' : 'Save record'}</button>{editingId && <button type="button" onClick={cancelEdit} className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">Cancel</button>}</div></div>
        </form> : <p className="text-xs text-slate-500">You have view access. An engineering manager can create or update these records.</p>}
      </section>
      <RecordTable title="Earthwork register" data={records.earthworks} onEdit={canManage ? (record) => startEdit('earthworks', record) : null} columns={[{key:'code',label:'Code'},{key:'activity',label:'Activity',render:(r)=>label(r.activity)},{key:'start_chainage_m',label:'Start ch.'},{key:'end_chainage_m',label:'End ch.'},{key:'quantity_m3',label:'Quantity m³'},{key:'compaction_pct',label:'Compaction %'},{key:'status',label:'Status',render:(r)=>label(r.status)}]} />
      <RecordTable title="Pavement layer register" data={records.pavement} onEdit={canManage ? (record) => startEdit('pavement', record) : null} columns={[{key:'code',label:'Code'},{key:'layer_type',label:'Layer',render:(r)=>label(r.layer_type)},{key:'material',label:'Material'},{key:'thickness_mm',label:'Thickness mm'},{key:'estimated_volume_m3',label:'Volume m³'},{key:'status',label:'Status',render:(r)=>label(r.status)}]} />
      <RecordTable title="Bridge and structure register" data={records.bridges} onEdit={canManage ? (record) => startEdit('bridges', record) : null} columns={[{key:'code',label:'Code'},{key:'name',label:'Structure'},{key:'bridge_type',label:'Type',render:(r)=>label(r.bridge_type)},{key:'span_count',label:'Spans'},{key:'total_length_m',label:'Length m'},{key:'status',label:'Status',render:(r)=>label(r.status)}]} />
      <RecordTable title="Drainage register" data={records.drainage} onEdit={canManage ? (record) => startEdit('drainage', record) : null} columns={[{key:'code',label:'Code'},{key:'drainage_type',label:'Type',render:(r)=>label(r.drainage_type)},{key:'material',label:'Material'},{key:'length_m',label:'Length m'},{key:'diameter_mm',label:'Diameter mm'},{key:'status',label:'Status',render:(r)=>label(r.status)}]} />
    </>}
  </div>;
}
