'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { rowsFrom } from '../../utils/workspace-module';
import { Plus, RefreshCw, Search, X, UserRound, MapPin } from 'lucide-react';

const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const label = 'mb-1 block text-xs font-semibold text-slate-600';
const ROLE_OPTIONS = [
  ['customer', 'Customer'], ['supplier', 'Supplier'], ['contractor', 'Contractor'],
  ['subcontractor', 'Subcontractor'], ['tenant', 'Tenant'], ['landlord', 'Landlord'],
  ['property_owner', 'Property Owner'], ['other', 'Other'],
];
const EMPTY = {
  contact_type: 'individual', display_name: '', first_name: '', last_name: '',
  legal_name: '', email: '', phone: '', website: '', tax_id: '', notes: '',
  is_active: true,
};
const EMPTY_ADDRESS = {
  address_type: 'residential', street_address: '', address_line_2: '',
  city: '', state: '', country: 'Nigeria', postal_code: '', is_default: false,
};
const errorText = (error) => error?.message || 'The request could not be completed.';

function Field({ title, value, onChange, type = 'text', required = false }) {
  return <label className="block"><span className={label}>{title}</span><input className={input} type={type} value={value ?? ''} onChange={onChange} required={required} /></label>;
}

export default function ContactsManagementView({ organizationId, permissions = [], title }) {
  const canView = permissions.includes('*') || permissions.includes('contacts.contact.view') || permissions.includes('contacts.contact.manage');
  const canManage = permissions.includes('*') || permissions.includes('contacts.contact.manage');
  const [contacts, setContacts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('true');
  const [roleFilter, setRoleFilter] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [addressForm, setAddressForm] = useState(EMPTY_ADDRESS);
  const [modalOpen, setModalOpen] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadContacts = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (activeFilter) params.set('is_active', activeFilter);
      if (roleFilter) params.set('role', roleFilter);
      if (search.trim()) params.set('search', search.trim());
      const response = await apiRequest('/contacts/?' + params.toString(), { organizationId });
      setContacts(rowsFrom(response));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [organizationId, activeFilter, roleFilter, search]);

  const loadAddresses = useCallback(async (contactId) => {
    if (!contactId) return;
    try {
      const response = await apiRequest(`/contacts/${contactId}/addresses/`, { organizationId });
      setAddresses(rowsFrom(response));
    } catch (e) {
      setAddresses([]);
      setError(errorText(e));
    }
  }, [organizationId]);

  useEffect(() => { loadContacts(); }, [loadContacts]);
  useEffect(() => { if (selected?.id) loadAddresses(selected.id); else setAddresses([]); }, [selected?.id, loadAddresses]);

  function openCreate() {
    setForm(EMPTY);
    setSelectedRoles([]);
    setEditing(false);
    setModalOpen(true);
    setError('');
  }

  function openEdit(contact) {
    setSelected(contact);
    setForm({ ...EMPTY, ...contact });
    setSelectedRoles((contact.roles || []).map((role) => role.role));
    setEditing(true);
    setModalOpen(true);
    setError('');
  }

  async function saveContact(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const saved = await apiRequest(editing ? `/contacts/${selected.id}/` : '/contacts/', {
        method: editing ? 'PATCH' : 'POST',
        body: { ...form, is_active: Boolean(form.is_active) },
        organizationId,
      });
      const existingRoles = editing ? (selected.roles || []).map((role) => role.role) : [];
      const toAdd = selectedRoles.filter((role) => !existingRoles.includes(role));
      const toRemove = editing ? (selected.roles || []).filter((role) => !selectedRoles.includes(role.role)) : [];
      for (const role of toAdd) {
        await apiRequest(`/contacts/${saved.id}/roles/`, {
          method: 'POST', body: { role }, organizationId,
        });
      }
      for (const role of toRemove) {
        await apiRequest(`/contacts/${saved.id}/roles/${role.id}/`, {
          method: 'DELETE', organizationId,
        });
      }
      const detail = await apiRequest(`/contacts/${saved.id}/`, { organizationId });
      setSelected(detail);
      setModalOpen(false);
      setNotice(editing ? 'Contact updated.' : 'Contact created.');
      await loadContacts();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(contact) {
    setBusy(true);
    setError('');
    try {
      const updated = await apiRequest(`/contacts/${contact.id}/`, {
        method: 'PATCH', body: { is_active: !contact.is_active }, organizationId,
      });
      if (selected?.id === contact.id) setSelected(updated);
      setNotice(updated.is_active ? 'Contact activated.' : 'Contact deactivated. Existing records are preserved.');
      await loadContacts();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveAddress(event) {
    event.preventDefault();
    if (!selected?.id) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/contacts/${selected.id}/addresses/`, {
        method: 'POST', body: addressForm, organizationId,
      });
      setAddressForm(EMPTY_ADDRESS);
      setAddressOpen(false);
      setNotice('Address saved.');
      await loadAddresses(selected.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function removeAddress(address) {
    if (!selected?.id) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/contacts/${selected.id}/addresses/${address.id}/`, {
        method: 'DELETE', organizationId,
      });
      await loadAddresses(selected.id);
      setNotice('Address removed.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!canView) return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">Your organization role does not have permission to view contacts.</div>;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-xl font-semibold text-slate-900">{title || 'Contacts'}</h1><p className="mt-1 text-sm text-slate-500">Manage people and organizations connected to this company.</p><p className="mt-1 text-xs text-slate-400">Tenant-scoped live records · Roles determine which workflows can use each contact.</p></div>
      <div className="flex gap-2">
        <button type="button" onClick={loadContacts} disabled={loading} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium"><RefreshCw size={14} className="mr-1 inline"/> Refresh</button>
        {canManage && <button type="button" onClick={openCreate} className="rounded-lg bg-purple-700 px-3 py-2 text-xs font-semibold text-white"><Plus size={14} className="mr-1 inline"/> Add contact</button>}
      </div>
    </div>
    {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <form onSubmit={(e) => { e.preventDefault(); setSearch(searchInput); }} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_190px_auto]">
        <label className="block"><span className={label}>Search contacts</span><div className="relative"><Search size={15} className="absolute left-3 top-2.5 text-slate-400"/><input className={input + ' pl-9'} value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Name, email, phone or tax ID"/></div></label>
        <label className="block"><span className={label}>Status</span><select className={input} value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}><option value="true">Active</option><option value="false">Inactive</option><option value="">All statuses</option></select></label>
        <label className="block"><span className={label}>Role</span><select className={input} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}><option value="">All roles</option>{ROLE_OPTIONS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
        <button className="self-end rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700">Search</button>
      </form>
    </section>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,.8fr)]">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-semibold">Contact directory</h2><p className="mt-1 text-xs text-slate-500">{contacts.length} records on this page</p></div>
        {loading ? <p className="p-8 text-center text-sm text-slate-500">Loading contacts…</p> : contacts.length === 0 ? <div className="p-10 text-center"><UserRound className="mx-auto text-slate-300" size={28}/><p className="mt-2 text-sm font-semibold text-slate-700">No contacts found</p><p className="mt-1 text-xs text-slate-500">{roleFilter === 'tenant' ? 'Create a contact and assign the Tenant role to make it available in the tenancy form.' : 'Try another search or add your first contact.'}</p>{canManage && <button onClick={openCreate} className="mt-4 rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white">Add contact</button>}</div> : <div className="divide-y divide-slate-100">{contacts.map((contact) => <button key={contact.id} type="button" onClick={() => setSelected(contact)} className={'flex w-full items-start justify-between gap-3 p-4 text-left hover:bg-slate-50 ' + (selected?.id === contact.id ? 'bg-purple-50/60' : '')}><span className="min-w-0"><strong className="block truncate text-sm text-slate-900">{contact.display_name}</strong><span className="mt-1 block text-xs text-slate-500">{contact.email || 'No email'}{contact.phone ? ' · ' + contact.phone : ''}</span><span className="mt-2 flex flex-wrap gap-1">{(contact.roles || []).map((role) => <span key={role.id} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">{ROLE_OPTIONS.find(([value]) => value === role.role)?.[1] || role.role}</span>)}</span></span><span className={'shrink-0 rounded-full px-2 py-1 text-[10px] ' + (contact.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>{contact.is_active ? 'Active' : 'Inactive'}</span></button>)}</div>}
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {selected ? <>
          <div className="border-b border-slate-100 p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-wide text-purple-700">Contact profile</p><h2 className="mt-1 text-base font-semibold">{selected.display_name}</h2><p className="mt-1 text-xs text-slate-500 capitalize">{selected.contact_type} · {selected.is_active ? 'Active' : 'Inactive'}</p></div>{canManage && <div className="flex gap-2"><button onClick={() => openEdit(selected)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">Edit</button><button disabled={busy} onClick={() => toggleActive(selected)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">{selected.is_active ? 'Deactivate' : 'Activate'}</button></div>}</div></div>
          <div className="space-y-3 p-4 text-xs"><div><p className="text-slate-400">Email</p><p className="mt-1 text-slate-800">{selected.email || '—'}</p></div><div><p className="text-slate-400">Phone</p><p className="mt-1 text-slate-800">{selected.phone || '—'}</p></div><div><p className="text-slate-400">Website</p><p className="mt-1 break-all text-slate-800">{selected.website || '—'}</p></div><div><p className="text-slate-400">Tax ID</p><p className="mt-1 text-slate-800">{selected.tax_id || '—'}</p></div><div><p className="text-slate-400">Notes</p><p className="mt-1 whitespace-pre-wrap text-slate-800">{selected.notes || '—'}</p></div></div>
          <div className="border-t border-slate-100 p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold"><MapPin size={14} className="mr-1 inline"/> Addresses</h3>{canManage && <button onClick={() => setAddressOpen(true)} className="text-xs font-semibold text-purple-700"><Plus size={13} className="mr-1 inline"/> Add address</button>}</div>{addresses.length ? <div className="space-y-2">{addresses.map((address) => <div key={address.id} className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 p-3"><div><p className="text-xs font-medium text-slate-800">{address.street_address}{address.address_line_2 ? ', ' + address.address_line_2 : ''}</p><p className="mt-1 text-[11px] text-slate-500">{[address.city,address.state,address.country,address.postal_code].filter(Boolean).join(', ')}</p><p className="mt-1 text-[10px] capitalize text-slate-400">{address.address_type}{address.is_default ? ' · Default' : ''}</p></div>{canManage && <button disabled={busy} onClick={() => removeAddress(address)} className="text-[11px] text-rose-700">Remove</button>}</div>)}</div> : <p className="text-xs text-slate-500">No addresses recorded.</p>}</div>
        </> : <div className="p-10 text-center"><UserRound className="mx-auto text-slate-300" size={28}/><p className="mt-2 text-sm font-semibold text-slate-700">Select a contact</p><p className="mt-1 text-xs text-slate-500">Choose a record to view its details, roles and addresses.</p></div>}
      </section>
    </div>
    {modalOpen && <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><form onSubmit={saveContact} className="my-6 max-h-[92vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{editing ? 'Edit contact' : 'Add contact'}</h2><button type="button" onClick={() => setModalOpen(false)}><X size={18}/></button></div><div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className={label}>Contact type</span><select className={input} value={form.contact_type} onChange={(e) => setForm({ ...form, contact_type: e.target.value })}><option value="individual">Individual</option><option value="organization">Organization</option></select></label><Field title="Display name" value={form.display_name} required onChange={(e) => setForm({ ...form, display_name: e.target.value })}/><Field title="First name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })}/><Field title="Last name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })}/><Field title="Legal name" value={form.legal_name} onChange={(e) => setForm({ ...form, legal_name: e.target.value })}/><Field title="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/><Field title="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}/><Field title="Website" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })}/><Field title="Tax ID" value={form.tax_id} onChange={(e) => setForm({ ...form, tax_id: e.target.value })}/></div><label className="block"><span className={label}>Notes</span><textarea className={input} rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}/></label><div><p className={label}>Contact roles</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{ROLE_OPTIONS.map(([value, name]) => <label key={value} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs"><input type="checkbox" checked={selectedRoles.includes(value)} onChange={(e) => setSelectedRoles((old) => e.target.checked ? [...old, value] : old.filter((role) => role !== value))}/>{name}</label>)}</div></div><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(form.is_active)} onChange={(e) => setForm({ ...form, is_active: e.target.checked })}/> Active contact</label><div className="flex justify-end gap-2"><button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button><button disabled={busy} className="rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save contact'}</button></div></form></div>}
    {addressOpen && selected && <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><form onSubmit={saveAddress} className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Add contact address</h2><button type="button" onClick={() => setAddressOpen(false)}><X size={18}/></button></div><div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className={label}>Address type</span><select className={input} value={addressForm.address_type} onChange={(e) => setAddressForm({ ...addressForm, address_type: e.target.value })}>{['office','billing','shipping','site','residential','other'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label><Field title="Street address" value={addressForm.street_address} required onChange={(e) => setAddressForm({ ...addressForm, street_address: e.target.value })}/><Field title="Address line 2" value={addressForm.address_line_2} onChange={(e) => setAddressForm({ ...addressForm, address_line_2: e.target.value })}/><Field title="City" value={addressForm.city} required onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}/><Field title="State" value={addressForm.state} onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}/><Field title="Country" value={addressForm.country} onChange={(e) => setAddressForm({ ...addressForm, country: e.target.value })}/><Field title="Postal code" value={addressForm.postal_code} onChange={(e) => setAddressForm({ ...addressForm, postal_code: e.target.value })}/></div><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={addressForm.is_default} onChange={(e) => setAddressForm({ ...addressForm, is_default: e.target.checked })}/> Default address</label><div className="flex justify-end gap-2"><button type="button" onClick={() => setAddressOpen(false)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button><button disabled={busy} className="rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white">Save address</button></div></form></div>}
  </div>;
}
