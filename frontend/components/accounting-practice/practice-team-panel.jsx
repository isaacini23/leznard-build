'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { Empty, StatePill } from './practice-ui';

export default function PracticeTeamPanel({ firmId, firmPermissions = [], clients = [], members = [], teamError = '', onChanged }) {
  const [assignments, setAssignments] = useState([]);
  const [roles, setRoles] = useState([]);
  const [staffInvitations, setStaffInvitations] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRoleId, setStaffRoleId] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [invitee, setInvitee] = useState('');
  const [clientId, setClientId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState([]);

  const can = (code) => firmPermissions.includes('*') || firmPermissions.includes(code);
  const canManageAssignments = can('accounting_practice.assignment.manage');
  const canInviteStaff = can('access.user.invite');
  const canManageMembers = can('access.role.manage');
  const activeMembers = members.filter((member) => member.status === 'active');
  const selectedClient = clients.find((client) => client.accepted_organization_id === clientId);
  const selectedMember = activeMembers.find((member) => member.user_id === staffId);
  const selectedRole = roles.find((role) => role.id === selectedMember?.role_id);
  const availablePermissions = useMemo(() => {
    const grant = selectedClient?.grant?.permissions || [];
    const rolePermissions = selectedRole?.permissions || [];
    return grant.filter((code) => rolePermissions.includes('*') || rolePermissions.includes(code));
  }, [selectedClient, selectedRole]);

  const load = async () => {
    if (!firmId) return;
    setError('');
    const tasks = await Promise.allSettled([
      can('accounting_practice.assignment.view') || canManageAssignments
        ? apiRequest('/accounting-practice/assignments/', { organizationId: firmId })
        : Promise.resolve([]),
      canManageMembers ? apiRequest('/roles/', { organizationId: firmId }) : Promise.resolve([]),
      canInviteStaff ? apiRequest('/invitations/', { organizationId: firmId }) : Promise.resolve([]),
    ]);
    if (tasks[0].status === 'fulfilled') setAssignments(Array.isArray(tasks[0].value) ? tasks[0].value : tasks[0].value?.results || []);
    else { setAssignments([]); setError(tasks[0].reason?.message || 'Unable to load client assignments.'); }
    if (tasks[1].status === 'fulfilled') setRoles(Array.isArray(tasks[1].value) ? tasks[1].value : tasks[1].value?.results || []);
    else if (canManageMembers) setError(tasks[1].reason?.message || 'Unable to load firm roles.');
    if (tasks[2].status === 'fulfilled') setStaffInvitations(Array.isArray(tasks[2].value) ? tasks[2].value : tasks[2].value?.results || []);
    else if (canInviteStaff) setError(tasks[2].reason?.message || 'Unable to load staff invitations.');
  };

  useEffect(() => { load(); }, [firmId, firmPermissions.join('|')]);

  useEffect(() => {
    setSelectedPermissions((current) => current.filter((code) => availablePermissions.includes(code)));
  }, [availablePermissions.join('|')]);

  const inviteStaff = async (event) => {
    event.preventDefault();
    if (!staffEmail.trim() || !staffRoleId) return;
    setBusy(true); setError(''); setNotice(''); setInviteToken('');
    try {
      const result = await apiRequest('/invitations/', {
        method: 'POST', organizationId: firmId,
        body: { email: staffEmail.trim(), role: staffRoleId, expires_in_days: 7 },
      });
      setInviteToken(result.token || '');
      setInvitee(result.email || staffEmail.trim());
      setStaffEmail('');
      setNotice('Staff invitation created. Share the one-time token securely.');
      await load();
    } catch (err) { setError(err.message || 'Unable to invite staff.'); }
    finally { setBusy(false); }
  };

  const updateMember = async (member, payload) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/organization-members/${member.id}/`, {
        method: 'PATCH', organizationId: firmId, body: payload,
      });
      setNotice('Firm membership updated.');
      await load();
      onChanged?.();
    } catch (err) { setError(err.message || 'Unable to update this team member.'); }
    finally { setBusy(false); }
  };

  const createAssignment = async (event) => {
    event.preventDefault();
    if (!clientId || !staffId || !selectedPermissions.length) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest('/accounting-practice/assignments/', {
        method: 'POST', organizationId: firmId,
        body: {
          client_organization_id: clientId,
          staff_user_id: staffId,
          permissions: selectedPermissions,
        },
      });
      setNotice("Client assignment saved. Staff access is limited by the owner's grant and the staff member's firm role.");
      setSelectedPermissions([]);
      await load();
      onChanged?.();
    } catch (err) { setError(err.message || 'Unable to assign this client.'); }
    finally { setBusy(false); }
  };

  const revokeAssignment = async (assignment) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/accounting-practice/assignments/${assignment.id}/`, {
        method: 'PATCH', organizationId: firmId, body: { status: 'revoked' },
      });
      setNotice('Client assignment revoked.');
      await load();
      onChanged?.();
    } catch (err) { setError(err.message || 'Unable to revoke this assignment.'); }
    finally { setBusy(false); }
  };

  const copyToken = async () => {
    try { await navigator.clipboard.writeText(inviteToken); setNotice('Invitation token copied.'); }
    catch { setError('Clipboard access was blocked. Select and copy the token manually.'); }
  };

  return <div className="space-y-5">
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {teamError && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{teamError}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-semibold">Firm members</h2><p className="mt-1 text-sm text-slate-500">Invite staff and maintain roles inside this accounting firm.</p></div>
      </div>
      {canInviteStaff && canManageMembers && <form onSubmit={inviteStaff} className="mb-5 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-[1fr_220px_auto]">
        <label className="text-xs font-medium text-slate-600">Staff email<input required type="email" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="accountant@firm.com" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/></label>
        <label className="text-xs font-medium text-slate-600">Firm role<select required value={staffRoleId} onChange={(e) => setStaffRoleId(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
        <button disabled={busy || !staffRoleId} className="self-end rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Invite staff</button>
      </form>}
      {!members.length ? <Empty title="No team membership data" description="Your role may not include permission to view firm members."/> :
        <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Member</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Administration</th></tr></thead><tbody className="divide-y divide-slate-100">{members.map((member) => <tr key={member.id}><td className="px-4 py-3"><p className="font-medium">{member.full_name || member.email}</p><p className="text-xs text-slate-500">{member.email}</p></td><td className="px-4 py-3">{canManageMembers ? <select disabled={busy || member.status !== 'active'} value={member.role_id || ''} onChange={(e) => updateMember(member, { role_id: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"><option value="" disabled>Select role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select> : (member.role_name || 'Unassigned')}</td><td className="px-4 py-3"><StatePill value={member.status}/></td><td className="px-4 py-3">{canManageMembers && member.status !== 'removed' && <button disabled={busy} onClick={() => updateMember(member, { status: member.status === 'active' ? 'suspended' : 'active' })} className="text-xs font-semibold text-violet-700 hover:underline">{member.status === 'active' ? 'Suspend' : 'Reactivate'}</button>}</td></tr>)}</tbody></table></div>}
      {!canInviteStaff && <p className="mt-3 text-xs text-slate-500">Your role does not allow staff invitations.</p>}
      {canInviteStaff && <div className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-2 text-sm font-semibold">Staff invitations</h3>{!staffInvitations.length ? <p className="text-xs text-slate-500">No staff invitations found.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[500px] text-left text-xs"><thead className="bg-slate-50 uppercase text-slate-500"><tr><th className="px-3 py-2">Email</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Expires</th></tr></thead><tbody className="divide-y divide-slate-100">{staffInvitations.map((invite) => <tr key={invite.id}><td className="px-3 py-2 font-medium">{invite.email}</td><td className="px-3 py-2">{invite.role || '—'}</td><td className="px-3 py-2"><StatePill value={invite.status}/></td><td className="px-3 py-2">{invite.expires_at ? new Date(invite.expires_at).toLocaleDateString('en-NG') : '—'}</td></tr>)}</tbody></table></div>}</div>}
    </section>

    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4"><h2 className="font-semibold">Client-to-staff assignments</h2><p className="mt-1 text-sm text-slate-500">Each assignment is limited to the client's active grant and the staff member's firm role.</p></div>
      {canManageAssignments && <form onSubmit={createAssignment} className="mb-5 space-y-4 rounded-xl bg-slate-50 p-4">
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-slate-600">Client company<select required value={clientId} onChange={(e) => { setClientId(e.target.value); setSelectedPermissions([]); }} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select active client</option>{clients.filter((client) => client.grant?.status === 'active').map((client) => <option key={client.accepted_organization_id} value={client.accepted_organization_id}>{client.accepted_organization_name}</option>)}</select></label><label className="text-xs font-medium text-slate-600">Firm staff member<select required value={staffId} onChange={(e) => { setStaffId(e.target.value); setSelectedPermissions([]); }} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select active member</option>{activeMembers.map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name || member.email} · {member.role_name || 'No role'}</option>)}</select></label></div>
        <div><p className="mb-2 text-xs font-semibold text-slate-600">Permissions to assign</p>{availablePermissions.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{availablePermissions.map((code) => <label key={code} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-2 text-xs"><input type="checkbox" checked={selectedPermissions.includes(code)} onChange={() => setSelectedPermissions((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code])} className="mt-0.5 accent-violet-700"/><span>{code}</span></label>)}</div> : <p className="text-xs text-slate-500">Select a client and a staff role with permissions that overlap the client's approved grant.</p>}</div>
        <button disabled={busy || !selectedPermissions.length} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save client assignment</button>
      </form>}
      {!assignments.length ? <Empty title="No staff assignments yet" description="Assignments appear here after a firm manager assigns an active client to a staff member."/> :
        <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Client</th><th className="px-4 py-3">Assigned staff</th><th className="px-4 py-3">Permission scope</th><th className="px-4 py-3">Assignment</th><th className="px-4 py-3">Client grant</th><th className="px-4 py-3"></th></tr></thead><tbody className="divide-y divide-slate-100">{assignments.map((assignment) => <tr key={assignment.id}><td className="px-4 py-3 font-medium">{assignment.client_organization_name}</td><td className="px-4 py-3">{assignment.staff_name || assignment.staff_email}</td><td className="px-4 py-3 text-xs text-slate-500"><span title={assignment.permissions.join(', ')}>{assignment.permissions.join(', ')}</span></td><td className="px-4 py-3"><StatePill value={assignment.status}/></td><td className="px-4 py-3"><StatePill value={assignment.client_grant_status || 'unknown'}/></td><td className="px-4 py-3">{canManageAssignments && assignment.status === 'active' && <button disabled={busy} onClick={() => revokeAssignment(assignment)} className="text-xs font-semibold text-rose-700 hover:underline">Revoke</button>}</td></tr>)}</tbody></table></div>}
    </section>

    {inviteToken && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-sm font-semibold text-emerald-900">Invitation token for {invitee}</p><textarea readOnly rows={2} value={inviteToken} className="mt-2 w-full rounded-lg border border-emerald-200 bg-white p-2 text-xs"/><button onClick={copyToken} className="mt-2 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900">Copy staff invitation token</button></div>}
  </div>;
}
