'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { ArrowLeft, Plus, RefreshCw } from 'lucide-react';

const emptyProperty = { name:'', property_type:'residential', tenure:'', address_line:'', city:'', state:'', country:'NG', year_built:'', total_area_sqm:'', status:'active', description:'' };
const emptyUnit = { label:'', unit_type:'flat', accommodation_type:'flat', bathroom_type:'', floor:'', bedrooms:1, bathrooms:1, area_sqm:'', rent_amount:'', occupancy_status:'vacant', available_from:'', description:'' };
const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const label = 'mb-1 block text-xs font-semibold text-slate-600';

function rows(data) { return Array.isArray(data) ? data : (data && Array.isArray(data.results) ? data.results : []); }
function clean(data) { return Object.fromEntries(Object.entries(data).filter((entry) => entry[1] !== '' && entry[1] !== null && entry[1] !== undefined)); }
function InputField({ title, value, onChange, type='text', required=false, options=null }) {
  return <label className="block"><span className={label}>{title}</span>{options ? <select className={input} value={value} onChange={onChange}>{options.map((v) => typeof v === 'string' ? <option key={v} value={v}>{v || 'Not specified'}</option> : <option key={v.value} value={v.value}>{v.label}</option>)}</select> : <input className={input} type={type} value={value ?? ''} onChange={onChange} required={required} />}</label>;
}

export default function PropertyManagementView({ organizationId, title, permissions=[] }) {
  const canView = permissions.includes('*') || permissions.includes('properties.property.view');
  const canManage = permissions.includes('*') || permissions.includes('properties.property.manage');
  const [properties,setProperties] = useState([]);
  const [selected,setSelected] = useState(null);
  const [units,setUnits] = useState([]);
  const [propertyForm,setPropertyForm] = useState(emptyProperty);
  const [unitForm,setUnitForm] = useState(emptyUnit);
  const [propertyOpen,setPropertyOpen] = useState(false);
  const [unitOpen,setUnitOpen] = useState(false);
  const [editingProperty,setEditingProperty] = useState(false);
  const [editingUnit,setEditingUnit] = useState(null);
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');

  const loadProperties = useCallback(async () => {
    setLoading(true); setError('');
    try { const data=await apiRequest('/properties/',{organizationId}); setProperties(rows(data)); }
    catch(e) { setError(e.message || 'Unable to load properties.'); }
    finally { setLoading(false); }
  },[organizationId]);

  const loadUnits = useCallback(async (id) => {
    try { const data=await apiRequest('/properties/'+id+'/units/',{organizationId}); setUnits(rows(data)); }
    catch(e) { setError(e.message || 'Unable to load units.'); }
  },[organizationId]);

  useEffect(() => { loadProperties(); },[loadProperties]);
  useEffect(() => { if(selected?.id) loadUnits(selected.id); else setUnits([]); },[selected?.id,loadUnits]);

  async function submitProperty(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const result=await apiRequest(editingProperty ? '/properties/'+selected.id+'/' : '/properties/',{method:editingProperty?'PATCH':'POST',body:clean(propertyForm),organizationId});
      setSelected(result); setPropertyOpen(false); setNotice(editingProperty?'Property updated.':'Property created.'); await loadProperties();
    } catch(err) { setError(err.message || 'Unable to save property.'); }
    finally { setBusy(false); }
  }
  async function submitUnit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const url=editingUnit ? '/units/'+editingUnit.id+'/' : '/properties/'+selected.id+'/units/';
      const result=await apiRequest(url,{method:editingUnit?'PATCH':'POST',body:clean(unitForm),organizationId});
      setUnits((old)=>editingUnit?old.map((u)=>u.id===result.id?result:u):[...old,result]);
      setUnitOpen(false); setNotice(editingUnit?'Unit updated.':'Unit created.'); await loadProperties();
    } catch(err) { setError(err.message || 'Unable to save unit.'); }
    finally { setBusy(false); }
  }
  function editProperty() { setPropertyForm({...emptyProperty,...selected,year_built:selected.year_built??'',total_area_sqm:selected.total_area_sqm??''}); setEditingProperty(true); setPropertyOpen(true); }
  function editUnit(unit) { setUnitForm({...emptyUnit,...unit,accommodation_type:unit.accommodation_type||'',bathroom_type:unit.bathroom_type||'',bedrooms:unit.bedrooms??'',bathrooms:unit.bathrooms??'',area_sqm:unit.area_sqm??'',rent_amount:unit.rent_amount??''}); setEditingUnit(unit); setUnitOpen(true); }
  function changeAccommodationType(value) {
    const category = ['single_room','self_contained'].includes(value) ? 'room'
      : ['flat','room_and_parlour'].includes(value) ? 'flat'
      : ['bungalow','house'].includes(value) ? 'house' : value;
    setUnitForm((current) => ({
      ...current,
      accommodation_type: value,
      unit_type: category,
      bedrooms: value === 'room_and_parlour' ? 1
        : ['flat','bungalow','house'].includes(value) ? (current.bedrooms || 1) : '',
      bathrooms: value === 'single_room' ? ''
        : value === 'self_contained' ? 1
        : ['room_and_parlour','flat','bungalow','house'].includes(value) ? (current.bathrooms || 1) : '',
      bathroom_type: value === 'self_contained' ? 'private'
        : value === 'single_room' ? (current.bathroom_type || 'shared') : '',
    }));
  }

  if(!canView) return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">Your role does not have permission to view properties.</div>;

  const propertyFields = [
    ['Property name','name','text'],['Address','address_line','text'],['City','city','text'],['State','state','text'],['Country code','country','text'],['Year built','year_built','number'],['Total area (m²)','total_area_sqm','number'],['Description','description','text']
  ];
  const unitFields = [
    ['Unit label','label','text'],['Floor','floor','text'],['Area (m²)','area_sqm','number'],['Rent amount','rent_amount','number'],['Available from','available_from','date'],['Description','description','text']
  ];
  const accommodationOptions = [
    {value:'single_room',label:'Single room'},
    {value:'self_contained',label:'Self-contained'},
    {value:'room_and_parlour',label:'Room and parlour'},
    {value:'flat',label:'Flat / apartment'},
    {value:'bungalow',label:'Bungalow'},
    {value:'house',label:'House'},
    {value:'shop',label:'Shop'},
    {value:'office',label:'Office'},
    {value:'warehouse',label:'Warehouse'},
    {value:'other',label:'Other'},
  ];

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-semibold text-slate-900">{title || 'Properties & Units'}</h1><p className="mt-1 text-sm text-slate-500">Create and manage properties, units and property details.</p><p className="mt-1 text-xs text-slate-400">Live organization data</p></div><div className="flex gap-2">{selected && <button onClick={()=>{setSelected(null);setNotice('');}} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"><ArrowLeft size={14}/> All properties</button>}{!selected && canManage && <button onClick={()=>{setPropertyForm(emptyProperty);setEditingProperty(false);setPropertyOpen(true);}} className="inline-flex items-center gap-2 rounded-lg bg-purple-700 px-3 py-2 text-xs font-semibold text-white"><Plus size={14}/> Add property</button>}<button onClick={()=>selected?loadUnits(selected.id):loadProperties()} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"><RefreshCw size={14}/> Refresh</button></div></div>
    {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    {!selected ? <section className="overflow-hidden rounded-xl border bg-white"><div className="border-b p-4"><h2 className="text-sm font-semibold">Properties</h2><p className="mt-1 text-xs text-slate-500">{properties.length} records</p></div>{loading?<p className="p-8 text-center text-sm text-slate-500">Loading properties…</p>:properties.length===0?<div className="p-10 text-center"><p className="text-sm font-semibold">No properties found</p><p className="mt-1 text-xs text-slate-500">Create your first property to begin.</p>{canManage&&<button onClick={()=>{setPropertyForm(emptyProperty);setEditingProperty(false);setPropertyOpen(true);}} className="mt-4 rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white">Create property</button>}</div>:<div className="divide-y">{properties.map((p)=><button key={p.id} onClick={()=>{setSelected(p);setNotice('');}} className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50"><span><strong className="block text-sm">{p.name}</strong><span className="mt-1 block text-xs text-slate-500">{p.address_line}, {p.city}{p.state?', '+p.state:''}</span><span className="mt-1 block text-[11px] capitalize text-slate-400">{p.property_type} · {p.unit_count??0} units · {p.vacant_units??0} vacant</span></span><span className="rounded-full bg-purple-50 px-3 py-1 text-[11px] capitalize text-purple-800">{p.status}</span></button>)}</div>}</section>:<>
      <section className="rounded-xl border bg-white p-5"><div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-semibold uppercase text-purple-700">Property details</p><h2 className="mt-1 text-lg font-semibold">{selected.name}</h2><p className="mt-1 text-sm text-slate-500">{selected.address_line}, {selected.city}{selected.state?', '+selected.state:''}, {selected.country}</p></div>{canManage&&<button onClick={editProperty} className="h-fit rounded-lg border px-3 py-2 text-xs font-semibold">Edit property</button>}</div><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Type',selected.property_type],['Tenure',selected.tenure||'—'],['Status',selected.status],['Year built',selected.year_built||'—'],['Area',selected.total_area_sqm?selected.total_area_sqm+' m²':'—'],['Units',units.length],['Vacant',units.filter(u=>u.occupancy_status==='vacant').length],['Occupied',units.filter(u=>u.occupancy_status==='occupied').length]].map(([k,v])=><div key={k} className="rounded-lg bg-slate-50 p-3"><span className="text-[11px] text-slate-500">{k}</span><strong className="mt-1 block text-sm capitalize">{v}</strong></div>)}</div>{selected.description&&<p className="mt-4 text-sm text-slate-600">{selected.description}</p>}</section>
      <section className="overflow-hidden rounded-xl border bg-white"><div className="flex items-center justify-between border-b p-4"><div><h2 className="text-sm font-semibold">Units</h2><p className="mt-1 text-xs text-slate-500">Units in {selected.name}</p></div>{canManage&&<button onClick={()=>{setUnitForm(emptyUnit);setEditingUnit(null);setUnitOpen(true);}} className="inline-flex items-center gap-2 rounded-lg bg-purple-700 px-3 py-2 text-xs font-semibold text-white"><Plus size={14}/> Add unit</button>}</div>{units.length===0?<p className="p-8 text-center text-sm text-slate-500">No units registered for this property.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-xs"><thead className="bg-slate-50"><tr>{['Unit','Accommodation','Floor','Bedrooms','Bathrooms','Rent','Occupancy',''].map(x=><th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody className="divide-y">{units.map(u=><tr key={u.id}><td className="px-4 py-3 font-semibold">{u.label}</td><td className="px-4 py-3 capitalize">{(u.accommodation_type||u.unit_type).replaceAll('_',' ')}</td><td className="px-4 py-3">{u.floor||'—'}</td><td className="px-4 py-3">{u.bedrooms??'—'}</td><td className="px-4 py-3">{u.bathrooms ? u.bathrooms+' · '+(u.bathroom_type||'') : (u.bathroom_type||'—')}</td><td className="px-4 py-3">{u.rent_amount??'—'}</td><td className="px-4 py-3 capitalize">{u.occupancy_status}</td><td className="px-4 py-3">{canManage&&<button onClick={()=>editUnit(u)} className="font-semibold text-purple-700">Edit</button>}</td></tr>)}</tbody></table></div>}</section>
    </>}
    {propertyOpen&&<div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><form onSubmit={submitProperty} className="my-6 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl"><h2 className="mb-5 text-lg font-semibold">{editingProperty?'Edit property':'Create property'}</h2><div className="grid gap-4 sm:grid-cols-2">{propertyFields.map(([name,key,type])=><InputField key={key} title={name} type={type} value={propertyForm[key]} required={['name','address_line','city'].includes(key)} onChange={e=>setPropertyForm(v=>({...v,[key]:e.target.value}))}/>)}<InputField title="Property type" value={propertyForm.property_type} options={['residential','commercial','industrial','mixed','land']} onChange={e=>setPropertyForm(v=>({...v,property_type:e.target.value}))}/><InputField title="Tenure" value={propertyForm.tenure} options={['','freehold','leasehold','other']} onChange={e=>setPropertyForm(v=>({...v,tenure:e.target.value}))}/><InputField title="Status" value={propertyForm.status} options={['active','inactive','sold']} onChange={e=>setPropertyForm(v=>({...v,status:e.target.value}))}/></div><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={()=>setPropertyOpen(false)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button><button disabled={busy} className="rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy?'Saving…':'Save property'}</button></div></form></div>}
    {unitOpen&&<div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><form onSubmit={submitUnit} className="my-6 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl"><h2 className="mb-5 text-lg font-semibold">{editingUnit?'Edit unit':'Add unit'}</h2><div className="grid gap-4 sm:grid-cols-2">{unitFields.map(([name,key,type])=><InputField key={key} title={name} type={type} value={unitForm[key]} required={key==='label'} onChange={e=>setUnitForm(v=>({...v,[key]:e.target.value}))}/>)}
      <InputField title="Accommodation type" value={unitForm.accommodation_type} options={[{value:'',label:'Select accommodation type'},...accommodationOptions]} onChange={e=>changeAccommodationType(e.target.value)}/>
      {unitForm.accommodation_type==='single_room'&&<InputField title="Bathroom arrangement" value={unitForm.bathroom_type} options={[{value:'shared',label:'Shared bathroom'},{value:'private',label:'Private bathroom'}]} onChange={e=>setUnitForm(v=>({...v,bathroom_type:e.target.value}))}/>}
      {unitForm.accommodation_type==='self_contained'&&<div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><strong className="block text-slate-800">Private bathroom</strong>Self-contained units are recorded with one private bathroom.</div>}
      {unitForm.accommodation_type==='room_and_parlour'&&<><div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><strong className="block text-slate-800">1 bedroom</strong>Room and parlour is recorded as one bedroom.</div><InputField title="Bathrooms" type="number" value={unitForm.bathrooms} required onChange={e=>setUnitForm(v=>({...v,bathrooms:e.target.value}))}/></>}
      {['flat','bungalow','house'].includes(unitForm.accommodation_type)&&<><InputField title="Bedrooms" type="number" value={unitForm.bedrooms} required onChange={e=>setUnitForm(v=>({...v,bedrooms:e.target.value}))}/><InputField title="Bathrooms" type="number" value={unitForm.bathrooms} required onChange={e=>setUnitForm(v=>({...v,bathrooms:e.target.value}))}/></>}
      <InputField title="Occupancy" value={unitForm.occupancy_status} options={['vacant','occupied','maintenance']} onChange={e=>setUnitForm(v=>({...v,occupancy_status:e.target.value}))}/></div><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={()=>setUnitOpen(false)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button><button disabled={busy} className="rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy?'Saving…':'Save unit'}</button></div></form></div>}
  </div>;
}
