'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '../../lib/api';
import { PERMISSION_GROUPS, DEFAULT_PERMISSIONS } from '../../config/accounting-practice';
import { asArray, pretty, date } from '../../utils/accounting-practice';
import { StatePill, Empty } from '../../components/accounting-practice/practice-ui';
import {
  Activity, ArrowUpRight, Building2, CalendarClock, CheckCircle2, ChevronDown,
  CircleAlert, Copy, FileText, Loader2, LockKeyhole, Mail, Plus, RefreshCw,
  ShieldCheck, Users, X
} from 'lucide-react';

function MoneyRows({ title, rows = [], totalLabel, total, amountKey = 'amount' }) {
  const money = (value) => value === null || value === undefined || value === ''
    ? '—'
    : Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
    <div className="border-b border-slate-100 px-4 py-3"><h3 className="text-sm font-semibold">{title}</h3></div>
    {!rows.length ? <p className="px-4 py-5 text-xs text-slate-500">No balances to display for this period.</p> :
      <div className="overflow-x-auto"><table className="w-full min-w-[360px] text-left text-xs">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-2">Account</th><th className="px-4 py-2 text-right">Amount</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map((row, index) => <tr key={row.code || row.id || row.name || index}>
          <td className="px-4 py-2.5"><span className="font-medium text-slate-800">{row.code ? `${row.code} · ` : ''}{row.name || row.account_name || 'Account'}</span>{row.category && <span className="ml-2 text-[10px] text-slate-400">{row.category}</span>}</td>
          <td className="px-4 py-2.5 text-right tabular-nums">{money(row[amountKey] ?? row.net_cash_flow ?? row.balance)}</td>
        </tr>)}</tbody>
        {total !== undefined && <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold"><tr><td className="px-4 py-2.5">{totalLabel || 'Total'}</td><td className="px-4 py-2.5 text-right tabular-nums">{money(total)}</td></tr></tfoot>}
      </table></div>}
  </section>;
}

export default function AccountingPracticePage() {
  const [organizations, setOrganizations] = useState([]);
  const [firm, setFirm] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [team, setTeam] = useState([]);
  const [teamError, setTeamError] = useState('');
  const [roles, setRoles] = useState([]);
  const [memberInvitations, setMemberInvitations] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [reviewItems, setReviewItems] = useState([]);
  const [reviewTasks, setReviewTasks] = useState([]);
  const [reviewerSelections, setReviewerSelections] = useState({});
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRoleId, setStaffRoleId] = useState('');
  const [memberRoleSelections, setMemberRoleSelections] = useState({});
  const [staffInviteToken, setStaffInviteToken] = useState('');
  const [assignmentClientId, setAssignmentClientId] = useState('');
  const [assignmentStaffId, setAssignmentStaffId] = useState('');
  const [assignmentPermissions, setAssignmentPermissions] = useState([]);
  const [bankCsvText, setBankCsvText] = useState('');
  const [bankImportAccountId, setBankImportAccountId] = useState('');
  const [bankReconForm, setBankReconForm] = useState({ start_date: '', end_date: '', statement_closing_balance: '' });
  const [bankMatchSelections, setBankMatchSelections] = useState({});
  const [selectedClient, setSelectedClient] = useState(null);
  const [clientWorkspace, setClientWorkspace] = useState(null);
  const [clientLoading, setClientLoading] = useState(false);
  const [reportAsOfDate, setReportAsOfDate] = useState('');
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [selectedLedgerAccountId, setSelectedLedgerAccountId] = useState('');
  const [ledgerStartDate, setLedgerStartDate] = useState('');
  const [ledgerEndDate, setLedgerEndDate] = useState('');
  const [ledgerLoading, setLedgerLoading] = useState(false);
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
      const [invitationResult, clientsResult] = await Promise.allSettled([
        apiRequest('/accountant-invitations/list/', { organizationId: organization.id }),
        apiRequest('/accounting-practice/clients/', { organizationId: organization.id })
      ]);
      if (clientsResult.status === 'rejected' && invitationResult.status === 'rejected') {
        throw clientsResult.reason || invitationResult.reason;
      }
      const clientRows = clientsResult.status === 'fulfilled' ? asArray(clientsResult.value) : [];
      const pendingInvitations = invitationResult.status === 'fulfilled'
        ? asArray(invitationResult.value).filter((item) => !item.accepted_organization_id)
        : [];
      // Accepted clients come only from the assignment-aware directory. The
      // invitation endpoint contributes pending invitations, never a broader
      // accepted-client list for staff who can invite but cannot manage clients.
      const invitationRows = [...clientRows, ...pendingInvitations];
      setInvitations(invitationRows);
      const activeClients = clientRows.filter((item) => item.accepted_organization_id && item.grant?.status === 'active');
      const queueResults = await Promise.allSettled(activeClients.map(async (item) => {
        const payload = await apiRequest('/journals/?status=draft&page_size=100', { organizationId: item.accepted_organization_id });
        return asArray(payload).map((journal) => ({ ...journal, clientId: item.accepted_organization_id, clientName: item.accepted_organization_name || 'Client organization', clientPermissions: item.grant?.permissions || [] }));
      }));
      const draftItems = queueResults.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
      const [membersResult, rolesResult, memberInvitesResult, assignmentsResult, reviewsResult] = await Promise.allSettled([
        apiRequest('/organization-members/', { organizationId: organization.id }),
        apiRequest('/roles/', { organizationId: organization.id }),
        apiRequest('/invitations/', { organizationId: organization.id }),
        apiRequest('/accounting-practice/assignments/', { organizationId: organization.id }),
        apiRequest('/accounting-practice/reviews/', { organizationId: organization.id })
      ]);
      if (membersResult.status === 'fulfilled') {
        const rows = asArray(membersResult.value);
        setTeam(rows);
        setMemberRoleSelections(Object.fromEntries(rows.map((member) => [member.id, member.role_id || ''])));
        setTeamError('');
      } else {
        setTeam([]);
        setTeamError(membersResult.reason?.message || 'Your firm role cannot view team membership.');
      }
      setRoles(rolesResult.status === 'fulfilled' ? asArray(rolesResult.value) : []);
      setMemberInvitations(memberInvitesResult.status === 'fulfilled' ? asArray(memberInvitesResult.value) : []);
      setAssignments(assignmentsResult.status === 'fulfilled' ? asArray(assignmentsResult.value) : []);
      const loadedReviews = reviewsResult.status === 'fulfilled' ? asArray(reviewsResult.value) : [];
      setReviewTasks(loadedReviews);
      setReviewItems(draftItems.filter((journal) => !loadedReviews.some((review) =>
        review.client_organization_id === journal.clientId
        && review.journal_entry_id === journal.id
        && review.status !== 'rejected'
      )));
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
  const canManageTeam = permissions.includes('accounting.practice.manage') || permissions.includes('access.role.manage') || permissions.includes('*');
  const canManageRoles = permissions.includes('access.role.manage') || permissions.includes('*');
  const pending = invitations.filter((item) => item.status === 'pending');
  const accepted = invitations.filter((item) => item.accepted_organization_id);
  const selectedAssignmentClient = accepted.find((client) => client.accepted_organization_id === assignmentClientId);
  const selectedAssignmentMember = team.find((member) => member.user_id === assignmentStaffId);
  const availableAssignmentPermissions = (selectedAssignmentClient?.grant?.permissions || []).filter((code) =>
    selectedAssignmentMember?.role_permissions?.includes('*') || selectedAssignmentMember?.role_permissions?.includes(code)
  );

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
    setBankImportAccountId('');
    setBankMatchSelections({});
    setClientLoading(true);
    setError('');
    setTab('client');
    try {
      const organizationId = client.accepted_organization_id;
      const me = await apiRequest('/me/', { organizationId });
      const granted = me.permissions || [];
      const can = (code) => granted.includes('*') || granted.includes(code);
      const currentDate = new Date().toISOString().slice(0, 10);
      const today = reportAsOfDate || currentDate;
      const yearStart = reportStartDate || `${today.slice(0, 4)}-01-01`;
      const reportEnd = reportEndDate || today;
      if (!reportAsOfDate) setReportAsOfDate(today);
      if (!reportStartDate) setReportStartDate(yearStart);
      if (!reportEndDate) setReportEndDate(reportEnd);
      const requests = await Promise.allSettled([
        can('accounting.account.view') ? apiRequest('/accounts/?active=true', { organizationId }) : Promise.resolve([]),
        can('accounting.journal.view') ? apiRequest('/journals/?page_size=100', { organizationId }) : Promise.resolve([]),
        can('reports.report.view') ? apiRequest(`/reports/trial-balance/?as_of=${today}`, { organizationId }) : Promise.resolve(null),
        can('reports.report.view') ? apiRequest(`/reports/balance-sheet/?as_of=${today}`, { organizationId }) : Promise.resolve(null),
        can('reports.report.view') ? apiRequest(`/reports/income-statement/?start=${yearStart}&end=${reportEnd}`, { organizationId }) : Promise.resolve(null),
        can('reports.report.view') ? apiRequest(`/reports/cash-flow/?start=${yearStart}&end=${reportEnd}`, { organizationId }) : Promise.resolve(null),
        can('accounting.ledger.view') ? apiRequest(`/reports/account-balances/?as_of=${today}`, { organizationId }) : Promise.resolve(null),
        can('reports.report.view') ? apiRequest(`/reports/retained-earnings/?as_of=${today}`, { organizationId }) : Promise.resolve(null),
        can('banking.account.view') ? apiRequest('/bank-accounts/', { organizationId }) : Promise.resolve([]),
        can('banking.reconciliation.view') ? apiRequest('/bank-transactions/?page_size=100', { organizationId }) : Promise.resolve([]),
        can('banking.reconciliation.view') ? apiRequest('/bank-reconciliations/?page_size=100', { organizationId }) : Promise.resolve([]),
        can('banking.account.view') ? apiRequest('/bank-accounts/balances/', { organizationId }) : Promise.resolve([])
      ]);
      const valueAt = (index, fallback = null) => requests[index].status === 'fulfilled' ? requests[index].value : fallback;
      const errors = requests.map((result, index) => result.status === 'rejected' ? ({ index, message: result.reason?.message || 'Request failed' }) : null).filter(Boolean);
      const bankAccounts = asArray(valueAt(8, []));
      setBankImportAccountId(bankAccounts[0]?.id || '');
      const ledgerAccounts = asArray(valueAt(0, [])).length
        ? asArray(valueAt(0, []))
        : asArray(valueAt(6)?.accounts || []);
      const defaultLedgerAccountId = ledgerAccounts[0]?.id || '';
      let generalLedger = null;
      if (can('accounting.ledger.view') && defaultLedgerAccountId) {
        try {
          generalLedger = await apiRequest(
            `/reports/general-ledger/?account=${defaultLedgerAccountId}&start=${yearStart}&end=${reportEnd}`,
            { organizationId }
          );
        } catch (ledgerError) {
          errors.push({ message: ledgerError.message || 'General ledger request failed.' });
        }
      }
      setSelectedLedgerAccountId(defaultLedgerAccountId);
      setLedgerStartDate(yearStart);
      setLedgerEndDate(reportEnd);
      setClientWorkspace({
        permissions: granted,
        accounts: asArray(valueAt(0, [])),
        journals: asArray(valueAt(1, [])),
        trialBalance: valueAt(2),
        balanceSheet: valueAt(3),
        incomeStatement: valueAt(4),
        cashFlow: valueAt(5),
        accountBalances: valueAt(6),
        generalLedger,
        retainedEarnings: valueAt(7),
        bankAccounts: asArray(valueAt(8, [])),
        bankTransactions: asArray(valueAt(9, [])),
        bankReconciliations: asArray(valueAt(10, [])),
        bankBalances: asArray(valueAt(11, [])),
        errors
      });
    } catch (err) {
      setError(err.message || 'Unable to open this client accounting workspace.');
    } finally {
      setClientLoading(false);
    }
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

  const loadGeneralLedger = async (accountId = selectedLedgerAccountId) => {
    if (!selectedClient || !accountId || !clientWorkspace?.permissions?.includes('accounting.ledger.view') && !clientWorkspace?.permissions?.includes('*')) return;
    setLedgerLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ account: accountId });
      if (ledgerStartDate) params.set('start', ledgerStartDate);
      if (ledgerEndDate) params.set('end', ledgerEndDate);
      const result = await apiRequest(`/reports/general-ledger/?${params.toString()}`, {
        organizationId: selectedClient.accepted_organization_id
      });
      setSelectedLedgerAccountId(accountId);
      setClientWorkspace((current) => current ? ({ ...current, generalLedger: result }) : current);
    } catch (err) {
      setError(err.message || 'Unable to load this general ledger.');
    } finally {
      setLedgerLoading(false);
    }
  };

  const createStaffInvitation = async (event) => {
    event.preventDefault();
    if (!firm || !staffEmail.trim() || !staffRoleId) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest('/invitations/', {
        method: 'POST', organizationId: firm.id,
        body: { email: staffEmail.trim(), role: staffRoleId, expires_in_days: 7 }
      });
      setStaffInviteToken(result.token || '');
      setStaffEmail('');
      setStaffRoleId('');
      await loadFirm(firm);
      setNotice(`Staff invitation created for ${result.email}. Copy the one-time token and share it securely.`);
    } catch (err) {
      setError(err.message || 'Unable to invite this staff member.');
    } finally {
      setBusy(false);
    }
  };

  const revokeStaffInvitation = async (invitation) => {
    if (!firm || !window.confirm(`Revoke the staff invitation for ${invitation.email}?`)) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/invitations/${invitation.id}/revoke/`, {
        method: 'POST', organizationId: firm.id
      });
      await loadFirm(firm);
      setNotice(`Staff invitation for ${invitation.email} was revoked.`);
    } catch (err) {
      setError(err.message || 'Unable to revoke this staff invitation.');
    } finally {
      setBusy(false);
    }
  };

  const updateMemberRole = async (member) => {
    const roleId = memberRoleSelections[member.id];
    if (!firm || !roleId || roleId === member.role_id) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/organization-members/${member.id}/`, {
        method: 'PATCH', organizationId: firm.id, body: { role_id: roleId }
      });
      await loadFirm(firm);
      setNotice(`Updated the firm role for ${member.email}.`);
    } catch (err) {
      setError(err.message || 'Unable to update this member role.');
    } finally {
      setBusy(false);
    }
  };

  const toggleMemberStatus = async (member) => {
    if (!firm) return;
    const nextStatus = member.status === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`${nextStatus === 'suspended' ? 'Suspend' : 'Reactivate'} ${member.email}?`)) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/organization-members/${member.id}/`, {
        method: 'PATCH', organizationId: firm.id, body: { status: nextStatus }
      });
      await loadFirm(firm);
      setNotice(`${member.email} is now ${nextStatus}.`);
    } catch (err) {
      setError(err.message || 'Unable to update this membership.');
    } finally {
      setBusy(false);
    }
  };

  const createClientAssignment = async (event) => {
    event.preventDefault();
    if (!firm || !assignmentClientId || !assignmentStaffId || !assignmentPermissions.length) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/accounting-practice/assignments/', {
        method: 'POST', organizationId: firm.id,
        body: {
          client_organization_id: assignmentClientId,
          staff_user_id: assignmentStaffId,
          permissions: assignmentPermissions
        }
      });
      await loadFirm(firm);
      setNotice('Client assignment saved. The staff member can now access only the assigned permission scope.');
    } catch (err) {
      setError(err.message || 'Unable to assign this client to the selected staff member.');
    } finally {
      setBusy(false);
    }
  };

  const revokeClientAssignment = async (assignment) => {
    if (!firm || !window.confirm(`Revoke ${assignment.staff_email}'s access to ${assignment.client_organization_name}?`)) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/accounting-practice/assignments/${assignment.id}/revoke/`, {
        method: 'POST', organizationId: firm.id
      });
      await loadFirm(firm);
      setNotice('Client assignment revoked.');
    } catch (err) {
      setError(err.message || 'Unable to revoke this assignment.');
    } finally {
      setBusy(false);
    }
  };

  const requestJournalReview = async (journal) => {
    if (!firm || !reviewerSelections[journal.clientId]) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/accounting-practice/reviews/', {
        method: 'POST', organizationId: firm.id,
        body: {
          client_organization_id: journal.clientId,
          journal_entry_id: journal.id,
          assigned_to_id: reviewerSelections[journal.clientId]
        }
      });
      await loadFirm(firm);
      setNotice('Journal review assigned.');
    } catch (err) {
      setError(err.message || 'Unable to assign this journal for review.');
    } finally {
      setBusy(false);
    }
  };

  const decideJournalReview = async (review, decision) => {
    if (!firm) return;
    const comment = decision === 'rejected' ? window.prompt('Please provide a reason for rejecting this journal:') : (window.prompt('Optional review comment:') || '');
    if (decision === 'rejected' && !comment?.trim()) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/accounting-practice/reviews/${review.id}/decision/`, {
        method: 'POST', organizationId: firm.id, body: { decision, comment: comment || '' }
      });
      await loadFirm(firm);
      setNotice(`Review marked ${decision}. This does not post the client journal.`);
    } catch (err) {
      setError(err.message || 'Unable to update this journal review.');
    } finally {
      setBusy(false);
    }
  };

  const reassignJournalReview = async (review) => {
    if (!firm) return;
    const reviewerId = reviewerSelections[`review-${review.id}`];
    if (!reviewerId) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/accounting-practice/reviews/', {
        method: 'POST', organizationId: firm.id,
        body: {
          client_organization_id: review.client_organization_id,
          journal_entry_id: review.journal_entry_id,
          assigned_to_id: reviewerId
        }
      });
      await loadFirm(firm);
      setNotice('Journal review reassigned.');
    } catch (err) {
      setError(err.message || 'Unable to reassign this journal review.');
    } finally {
      setBusy(false);
    }
  };

  const importBankStatement = async (event) => {
    event.preventDefault();
    if (!selectedClient || !bankImportAccountId || !bankCsvText.trim()) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest('/bank-transactions/import/', {
        method: 'POST', organizationId: selectedClient.accepted_organization_id,
        body: { bank_account_id: bankImportAccountId, csv_text: bankCsvText, filename: 'accounting-practice-statement.csv' }
      });
      setBankCsvText('');
      await openClientWorkspace(selectedClient);
      setNotice(`Statement import processed: ${result.imported_rows} imported, ${result.rejected_rows} rejected.`);
    } catch (err) {
      setError(err.message || 'Unable to import this bank statement.');
    } finally {
      setBusy(false);
    }
  };

  const matchBankTransaction = async (transaction) => {
    if (!selectedClient || !clientWorkspace) return;
    const lineId = bankMatchSelections[transaction.id];
    if (!lineId) {
      setError('Select a matching posted journal line first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/bank-transactions/${transaction.id}/match/`, {
        method: 'POST', organizationId: selectedClient.accepted_organization_id,
        body: { journal_line_id: lineId }
      });
      await openClientWorkspace(selectedClient);
      setNotice('Bank transaction matched to the selected ledger line.');
    } catch (err) {
      setError(err.message || 'Unable to match this bank transaction.');
    } finally {
      setBusy(false);
    }
  };

  const createBankReconciliation = async (event) => {
    event.preventDefault();
    if (!selectedClient || !bankImportAccountId || !bankReconForm.start_date || !bankReconForm.end_date || bankReconForm.statement_closing_balance === '') return;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/bank-reconciliations/', {
        method: 'POST', organizationId: selectedClient.accepted_organization_id,
        body: {
          bank_account_id: bankImportAccountId,
          start_date: bankReconForm.start_date,
          end_date: bankReconForm.end_date,
          statement_closing_balance: bankReconForm.statement_closing_balance
        }
      });
      await openClientWorkspace(selectedClient);
      setNotice('Bank reconciliation period created.');
    } catch (err) {
      setError(err.message || 'Unable to create this reconciliation.');
    } finally {
      setBusy(false);
    }
  };

  const completeBankReconciliation = async (reconciliation) => {
    if (!selectedClient) return;
    if (!window.confirm('Complete this reconciliation? The backend will verify all matching and balance conditions.')) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/bank-reconciliations/${reconciliation.id}/complete/`, {
        method: 'POST', organizationId: selectedClient.accepted_organization_id
      });
      await openClientWorkspace(selectedClient);
      setNotice('Bank reconciliation completed.');
    } catch (err) {
      setError(err.message || 'Unable to complete this reconciliation.');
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
    { id: 'banking', label: 'Bank reconciliation', icon: Activity },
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
            <div className="flex flex-wrap items-center gap-2"><StatePill value={item.grant?.status || item.status} /><span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{item.grant?.permissions?.length || 0} approved permissions</span>{item.grant?.status === 'active' && <button onClick={() => openClientWorkspace(item)} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white">Open client workspace</button>}</div>
          </div>)}</div>}
        </section>}

        {tab === 'invitations' && <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center"><div><h2 className="font-semibold">Invitations & access</h2><p className="mt-1 text-sm text-slate-500">Invite client owners to authorize your firm to work with their company.</p></div><button disabled={!canInvite} onClick={() => setShowInvite(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16}/>Invite a client</button></div>
          {!canInvite && <p className="m-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Your current firm role does not include permission to invite clients.</p>}
          {!invitations.length ? <div className="p-5"><Empty title="No invitations yet" description="Create an invitation to start an owner-approved client relationship." /></div> :
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Client email</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Expires</th><th className="px-5 py-3">Client organization</th><th className="px-5 py-3">Access grant</th><th className="px-5 py-3"></th></tr></thead><tbody className="divide-y divide-slate-100">{invitations.map((item)=><tr key={item.id}><td className="px-5 py-3 font-medium">{item.email}</td><td className="px-5 py-3"><StatePill value={item.status}/></td><td className="px-5 py-3 whitespace-nowrap">{date(item.expires_at)}</td><td className="px-5 py-3">{item.accepted_organization_name || '—'}</td><td className="px-5 py-3">{item.grant ? <StatePill value={item.grant.status}/> : '—'}</td><td className="px-5 py-3">{item.status === 'pending' && canInvite && <button disabled={busy} onClick={()=>revokeInvitation(item)} className="text-xs font-semibold text-rose-700 hover:underline">Revoke</button>}</td></tr>)}</tbody></table></div>}
        </section>}

        {tab === 'queue' && <div className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5"><h2 className="font-semibold">Assigned journal reviews</h2><p className="mt-1 text-sm text-slate-500">Review decisions and comments are recorded in the firm tenant. Approving a review does not post the client's journal.</p></div>
            {!reviewTasks.length ? <div className="p-5"><Empty title="No assigned reviews" description="Create a review from an accessible client's draft journal, or wait for a partner to assign one to you." /></div> :
              <div className="divide-y divide-slate-100">{reviewTasks.map((review) => <article key={review.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{review.client_organization_name}</p><p className="mt-1 text-sm text-slate-700">{review.journal?.description || 'Client journal'} · {review.journal?.reference || review.journal_entry_id}</p><p className="mt-1 text-xs text-slate-500">{review.journal?.entry_date ? date(review.journal.entry_date) : 'Journal date unavailable'} · Assigned to {review.assigned_to}</p></div><StatePill value={review.status}/></div>
                {review.decision_comment && <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{review.decision_comment}</p>}
                {review.status === 'pending' && <div className="flex flex-wrap items-center gap-2"><button disabled={busy} onClick={() => decideJournalReview(review, 'approved')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Approve review</button><button disabled={busy} onClick={() => decideJournalReview(review, 'rejected')} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-50">Reject with reason</button>{canManageTeam && <><select value={reviewerSelections[`review-${review.id}`] || ''} onChange={(e) => setReviewerSelections((current) => ({ ...current, [`review-${review.id}`]: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"><option value="">Reassign to…</option>{team.filter((member) => member.status === 'active' && (member.role_permissions?.includes('*') || member.role_permissions?.includes('accounting.practice.manage') || assignments.some((assignment) => assignment.client_organization_id === review.client_organization_id && assignment.staff_user_id === member.user_id && assignment.status === 'active' && assignment.permissions.includes('accounting.journal.view')))).map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name || member.email}</option>)}</select><button disabled={busy || !reviewerSelections[`review-${review.id}`]} onClick={() => reassignJournalReview(review)} className="rounded-lg border border-violet-200 px-3 py-2 text-xs font-semibold text-violet-700 disabled:opacity-50">Reassign</button></>}</div>}
                {review.events?.length > 0 && <details className="text-xs"><summary className="cursor-pointer font-semibold text-slate-600">Review history ({review.events.length})</summary><ol className="mt-2 space-y-2 border-l border-slate-200 pl-3">{review.events.map((event) => <li key={event.id}><span className="font-medium">{event.event_type}</span> · {event.actor} · {date(event.created_at)}{event.comment && <p className="mt-0.5 text-slate-500">{event.comment}</p>}</li>)}</ol></details>}
              </article>)}</div>}
          </section>
          {canManageTeam && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5"><h2 className="font-semibold">Draft journals awaiting review assignment</h2><p className="mt-1 text-sm text-slate-500">Only journals from active client grants are listed. Choose a staff member who has an active assignment and journal-view permission.</p></div>
            {!reviewItems.length ? <div className="p-5 text-sm text-slate-500">No draft journals are currently available.</div> : <div className="divide-y divide-slate-100">{reviewItems.map((item) => <div key={item.clientId + item.id} className="flex flex-col justify-between gap-3 p-5 lg:flex-row lg:items-center"><div><p className="font-semibold">{item.clientName}</p><p className="mt-1 text-sm text-slate-700">{item.description || 'Journal entry'} · {item.reference || item.id}</p><p className="mt-1 text-xs text-slate-500">{date(item.entry_date)} · {item.currency || ''} · Draft</p></div><div className="flex flex-wrap items-center gap-2"><select aria-label="Select reviewer" value={reviewerSelections[item.clientId] || ''} onChange={(e) => setReviewerSelections((current) => ({ ...current, [item.clientId]: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"><option value="">Select assigned reviewer</option>{team.filter((member) => {
              const isPracticeManager = member.role_permissions?.includes('*') || member.role_permissions?.includes('access.role.manage') || member.role_permissions?.includes('accounting.practice.manage');
              const hasClientAssignment = assignments.some((assignment) => assignment.client_organization_id === item.clientId && assignment.staff_user_id === member.user_id && assignment.status === 'active' && assignment.permissions.includes('accounting.journal.view'));
              return member.status === 'active' && (isPracticeManager || hasClientAssignment);
            }).map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name || member.email}</option>)}</select><button disabled={busy || !reviewerSelections[item.clientId]} onClick={() => requestJournalReview(item)} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Assign review</button><button onClick={() => openClientWorkspace(invitations.find((invite) => invite.accepted_organization_id === item.clientId))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Open client</button></div></div>)}</div>}
          </section>}
        </div>}
        {tab === 'team' && <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4"><h2 className="font-semibold">Practice team and invitations</h2><p className="mt-1 text-sm text-slate-500">Invite staff into the firm and assign their firm roles. Staff access to client data is controlled separately through client assignments.</p></div>
            {canInvite && <form onSubmit={createStaffInvitation} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><input required type="email" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="Staff email address" className="rounded-lg border border-slate-300 px-3 py-2 text-sm"/><select required value={staffRoleId} onChange={(e) => setStaffRoleId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select firm role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select><button disabled={busy || !roles.length} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Invite staff</button></form>}
            {staffInviteToken && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3"><p className="text-xs font-semibold text-emerald-800">One-time staff invitation token</p><textarea readOnly rows={2} value={staffInviteToken} className="mt-2 w-full rounded-lg border border-emerald-200 bg-white p-2 text-xs"/><button onClick={() => navigator.clipboard.writeText(staffInviteToken)} className="mt-2 text-xs font-semibold text-emerald-800 underline">Copy token</button></div>}
            {teamError && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{teamError}</p>}
            <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Team member</th><th className="px-4 py-3">Firm role</th><th className="px-4 py-3">Membership</th><th className="px-4 py-3"></th></tr></thead><tbody className="divide-y divide-slate-100">{team.map((member) => <tr key={member.id}><td className="px-4 py-3"><p className="font-medium">{member.full_name || member.email}</p><p className="text-xs text-slate-500">{member.email}</p></td><td className="px-4 py-3">{canManageRoles ? <select value={memberRoleSelections[member.id] || ''} onChange={(e) => setMemberRoleSelections((current) => ({ ...current, [member.id]: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs">{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select> : member.role_name || '—'}</td><td className="px-4 py-3"><StatePill value={member.status || 'active'}/></td><td className="px-4 py-3"><div className="flex flex-wrap items-center gap-3">{canManageRoles && <button disabled={busy || !memberRoleSelections[member.id] || memberRoleSelections[member.id] === member.role_id} onClick={() => updateMemberRole(member)} className="text-xs font-semibold text-violet-700 disabled:opacity-40">Save role</button>}{canManageRoles && <button disabled={busy} onClick={() => toggleMemberStatus(member)} className="text-xs font-semibold text-rose-700 disabled:opacity-40">{member.status === 'active' ? 'Suspend' : 'Reactivate'}</button>}</div></td></tr>)}</tbody></table></div>
            {memberInvitations.length > 0 && <div className="mt-5"><h3 className="mb-2 text-sm font-semibold">Member invitations</h3><div className="divide-y divide-slate-100 rounded-xl border border-slate-200">{memberInvitations.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs"><div><p className="font-medium">{item.email}</p><p className="text-slate-500">{item.role || 'No role'} · expires {date(item.expires_at)}</p></div><div className="flex items-center gap-3"><StatePill value={item.status}/>{item.status === 'pending' && canInvite && <button disabled={busy} onClick={() => revokeStaffInvitation(item)} className="font-semibold text-rose-700">Revoke</button>}</div></div>)}</div></div>}
          </section>
          {canManageTeam && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4"><h2 className="font-semibold">Client-to-staff assignments</h2><p className="mt-1 text-sm text-slate-500">Each assignment is restricted to the permissions approved by the client owner and held by the staff member's firm role.</p></div>
            <form onSubmit={createClientAssignment} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2"><select required value={assignmentClientId} onChange={(e) => { setAssignmentClientId(e.target.value); setAssignmentPermissions([]); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select active client</option>{accepted.filter((client) => client.grant?.status === 'active').map((client) => <option key={client.accepted_organization_id} value={client.accepted_organization_id}>{client.accepted_organization_name}</option>)}</select><select required value={assignmentStaffId} onChange={(e) => { setAssignmentStaffId(e.target.value); setAssignmentPermissions([]); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select active staff member</option>{team.filter((member) => member.status === 'active').map((member) => <option key={member.user_id} value={member.user_id}>{member.full_name || member.email} · {member.role_name || 'No role'}</option>)}</select></div>
              <div className="grid gap-2 sm:grid-cols-2">{availableAssignmentPermissions.map((code) => <label key={code} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs"><input type="checkbox" checked={assignmentPermissions.includes(code)} onChange={() => setAssignmentPermissions((current) => current.includes(code) ? current.filter((value) => value !== code) : [...current, code])} className="accent-violet-700"/>{code}</label>)}</div>
              <button disabled={busy || !assignmentClientId || !assignmentStaffId || !assignmentPermissions.length} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save client assignment</button>
            </form>
            <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[700px] text-left text-xs"><thead className="bg-slate-50 uppercase text-slate-500"><tr><th className="px-3 py-2">Client</th><th className="px-3 py-2">Staff</th><th className="px-3 py-2">Permissions</th><th className="px-3 py-2">Status</th><th className="px-3 py-2"></th></tr></thead><tbody className="divide-y divide-slate-100">{assignments.map((assignment) => <tr key={assignment.id}><td className="px-3 py-3">{assignment.client_organization_name}</td><td className="px-3 py-3">{assignment.staff_email}</td><td className="max-w-xs px-3 py-3">{assignment.permissions.join(', ')}</td><td className="px-3 py-3"><StatePill value={assignment.status}/></td><td className="px-3 py-3">{assignment.status === 'active' && <button disabled={busy} onClick={() => revokeClientAssignment(assignment)} className="font-semibold text-rose-700">Revoke</button>}</td></tr>)}</tbody></table></div>
          </section>}
        </div>}
        {tab === 'client' && <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="font-semibold">{selectedClient?.accepted_organization_name || 'Client accounting workspace'}</h2><p className="mt-1 text-xs text-slate-500">Client tenant · requests are made using the approved organization context.</p></div><button onClick={() => { setSelectedClient(null); setClientWorkspace(null); setTab('clients'); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">Back to clients</button></div>
          {clientLoading ? <div className="p-8 text-center text-sm text-slate-500">Loading client accounting records…</div> : !clientWorkspace ? <div className="p-5"><Empty title="Client workspace not loaded" description="Check that the grant is active and the approved permission scope includes the requested accounting modules." /></div> :
          <div className="space-y-5 p-5">
            <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Chart of accounts</p><p className="mt-1 text-2xl font-semibold">{clientWorkspace.accounts.length}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Journal entries</p><p className="mt-1 text-2xl font-semibold">{clientWorkspace.journals.length}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Trial balance</p><p className="mt-1 text-sm font-semibold">{clientWorkspace.trialBalance ? 'Available' : 'Not granted'}</p></div></div>
            <form onSubmit={(event) => { event.preventDefault(); openClientWorkspace(selectedClient); }} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"><label className="text-xs font-medium text-slate-600">As at date<input type="date" value={reportAsOfDate} onChange={(e) => setReportAsOfDate(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"/></label><label className="text-xs font-medium text-slate-600">Statement start<input type="date" value={reportStartDate} onChange={(e) => setReportStartDate(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"/></label><label className="text-xs font-medium text-slate-600">Statement end<input type="date" value={reportEndDate} onChange={(e) => setReportEndDate(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"/></label><button disabled={clientLoading} className="rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Refresh reports</button></form>
            <div><h3 className="mb-2 font-semibold">Chart of accounts</h3><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[520px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Account</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Category</th></tr></thead><tbody className="divide-y divide-slate-100">{clientWorkspace.accounts.map((account)=><tr key={account.id}><td className="px-4 py-3">{account.code}</td><td className="px-4 py-3 font-medium">{account.name}</td><td className="px-4 py-3">{account.account_type}</td><td className="px-4 py-3">{account.category}</td></tr>)}</tbody></table></div></div>
            <div><h3 className="mb-2 font-semibold">Journal register</h3><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Description</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{clientWorkspace.journals.map((journal)=><tr key={journal.id}><td className="px-4 py-3 whitespace-nowrap">{date(journal.entry_date)}</td><td className="px-4 py-3">{journal.reference || '—'}</td><td className="px-4 py-3">{journal.description}</td><td className="px-4 py-3"><StatePill value={journal.status}/></td><td className="px-4 py-3">{journal.status === 'draft' && (clientWorkspace.permissions.includes('*') || clientWorkspace.permissions.includes('accounting.journal.post')) ? <button disabled={busy} onClick={()=>postClientJournal(journal)} className="text-xs font-semibold text-violet-700 hover:underline">Post journal</button> : '—'}</td></tr>)}</tbody></table></div></div>
            <div className="grid gap-4 lg:grid-cols-2">
              {clientWorkspace.trialBalance && <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="border-b border-slate-100 px-4 py-3"><h3 className="text-sm font-semibold">Trial balance · as at {date(clientWorkspace.trialBalance.as_of)}</h3></div><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-3 py-2 text-left">Code</th><th className="px-3 py-2 text-left">Account</th><th className="px-3 py-2 text-right">Debit</th><th className="px-3 py-2 text-right">Credit</th></tr></thead><tbody className="divide-y divide-slate-100">{(clientWorkspace.trialBalance.rows || []).map((row) => <tr key={row.code}><td className="px-3 py-2">{row.code}</td><td className="px-3 py-2">{row.name}</td><td className="px-3 py-2 text-right tabular-nums">{Number(row.debit).toLocaleString()}</td><td className="px-3 py-2 text-right tabular-nums">{Number(row.credit).toLocaleString()}</td></tr>)}</tbody><tfoot className="bg-slate-50 font-semibold"><tr><td colSpan={2} className="px-3 py-2">Totals · {clientWorkspace.trialBalance.balanced ? 'Balanced' : 'Out of balance'}</td><td className="px-3 py-2 text-right">{Number(clientWorkspace.trialBalance.total_debit).toLocaleString()}</td><td className="px-3 py-2 text-right">{Number(clientWorkspace.trialBalance.total_credit).toLocaleString()}</td></tr></tfoot></table></div></section>}
              {clientWorkspace.balanceSheet && <div className="space-y-3"><MoneyRows title="Balance sheet · Assets" rows={clientWorkspace.balanceSheet.assets} total={clientWorkspace.balanceSheet.total_assets}/><MoneyRows title="Balance sheet · Liabilities" rows={clientWorkspace.balanceSheet.liabilities} total={clientWorkspace.balanceSheet.total_liabilities}/><MoneyRows title="Balance sheet · Equity" rows={clientWorkspace.balanceSheet.equity} total={clientWorkspace.balanceSheet.total_equity}/><p className="text-xs text-slate-500">Liabilities and equity: {Number(clientWorkspace.balanceSheet.total_liabilities_and_equity).toLocaleString()} · {clientWorkspace.balanceSheet.balanced ? 'Balanced' : `Difference: ${clientWorkspace.balanceSheet.difference}`}</p></div>}
              {clientWorkspace.incomeStatement && <div className="space-y-3"><MoneyRows title="Income statement · Income" rows={clientWorkspace.incomeStatement.income} total={clientWorkspace.incomeStatement.total_income}/><MoneyRows title="Cost of sales" rows={clientWorkspace.incomeStatement.cost_of_sales} total={clientWorkspace.incomeStatement.total_cost_of_sales}/><MoneyRows title="Operating expenses" rows={clientWorkspace.incomeStatement.expenses} total={clientWorkspace.incomeStatement.total_expenses}/><div className="rounded-xl bg-violet-50 p-4 text-sm font-semibold text-violet-950">Gross profit: {Number(clientWorkspace.incomeStatement.gross_profit).toLocaleString()} · Net profit: {Number(clientWorkspace.incomeStatement.net_profit).toLocaleString()}</div></div>}
              {clientWorkspace.cashFlow && <div className="space-y-3"><section className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="text-sm font-semibold">Cash flow · Operating activities</h3><dl className="mt-3 space-y-2 text-xs"><div className="flex justify-between"><dt className="text-slate-500">Net profit</dt><dd className="font-semibold tabular-nums">{Number(clientWorkspace.cashFlow.operating?.net_profit || 0).toLocaleString()}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Non-cash adjustments</dt><dd className="font-semibold tabular-nums">{Number(clientWorkspace.cashFlow.operating?.non_cash_adjustments?.total || 0).toLocaleString()}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Working-capital changes</dt><dd className="font-semibold tabular-nums">{Number(clientWorkspace.cashFlow.operating?.working_capital_adjustment || 0).toLocaleString()}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Other operating adjustments</dt><dd className="font-semibold tabular-nums">{Number(clientWorkspace.cashFlow.operating?.other_operating_adjustment_total || 0).toLocaleString()}</dd></div><div className="flex justify-between border-t border-slate-100 pt-2"><dt className="font-semibold">Net operating cash flow</dt><dd className="font-semibold tabular-nums">{Number(clientWorkspace.cashFlow.operating?.total || 0).toLocaleString()}</dd></div></dl></section><MoneyRows title="Cash flow · Investing activities" rows={clientWorkspace.cashFlow.investing?.accounts || []} total={clientWorkspace.cashFlow.investing?.total} amountKey="net_cash_flow"/><MoneyRows title="Cash flow · Financing activities" rows={clientWorkspace.cashFlow.financing?.accounts || []} total={clientWorkspace.cashFlow.financing?.total} amountKey="net_cash_flow"/><p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">Opening cash: {Number(clientWorkspace.cashFlow.opening_cash_and_bank).toLocaleString()} · Net change: {Number(clientWorkspace.cashFlow.net_change_in_cash).toLocaleString()} · Closing cash: {Number(clientWorkspace.cashFlow.closing_cash_and_bank).toLocaleString()}</p></div>}
              {clientWorkspace.retainedEarnings && <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="text-sm font-semibold">Retained earnings</h3><dl className="mt-3 space-y-2 text-xs">{[['Ledger balance',clientWorkspace.retainedEarnings.retained_earnings_ledger],['Prior unclosed profit',clientWorkspace.retainedEarnings.prior_unclosed_profit],['Current-year profit',clientWorkspace.retainedEarnings.current_year_profit],['Total retained earnings',clientWorkspace.retainedEarnings.total_retained_earnings]].map(([label,value]) => <div key={label} className="flex justify-between gap-3"><dt className="text-slate-500">{label}</dt><dd className="font-semibold tabular-nums">{Number(value).toLocaleString()}</dd></div>)}</dl></div>}
              {clientWorkspace.accountBalances && <MoneyRows title="General ledger account balances" rows={clientWorkspace.accountBalances.accounts || []} amountKey="balance"/>}
            </div>
            {clientWorkspace.permissions.includes('accounting.ledger.view') || clientWorkspace.permissions.includes('*') ? <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 p-4"><h3 className="font-semibold">General ledger</h3><p className="mt-1 text-xs text-slate-500">Account-level posted and reversed journal activity with running balances.</p></div>
              <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 bg-slate-50 p-4"><label className="text-xs font-medium text-slate-600">Account<select value={selectedLedgerAccountId} onChange={(e) => setSelectedLedgerAccountId(e.target.value)} className="mt-1 block min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select account</option>{(clientWorkspace.accounts.length ? clientWorkspace.accounts : clientWorkspace.accountBalances?.accounts || []).map((account) => <option key={account.id} value={account.id}>{account.code} · {account.name}</option>)}</select></label><label className="text-xs font-medium text-slate-600">Start date<input type="date" value={ledgerStartDate} onChange={(e) => setLedgerStartDate(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"/></label><label className="text-xs font-medium text-slate-600">End date<input type="date" value={ledgerEndDate} onChange={(e) => setLedgerEndDate(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"/></label><button disabled={ledgerLoading || !selectedLedgerAccountId} onClick={() => loadGeneralLedger()} className="rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{ledgerLoading ? 'Loading…' : 'Load ledger'}</button></div>
              {!clientWorkspace.generalLedger ? <p className="p-4 text-sm text-slate-500">Select an account and load its ledger.</p> : <><div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2"><div><p className="text-xs text-slate-500">Opening balance</p><p className="mt-1 text-lg font-semibold tabular-nums">{Number(clientWorkspace.generalLedger.opening_balance).toLocaleString()}</p></div><div><p className="text-xs text-slate-500">Closing balance</p><p className="mt-1 text-lg font-semibold tabular-nums">{Number(clientWorkspace.generalLedger.closing_balance).toLocaleString()}</p></div></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-slate-50 uppercase text-[10px] text-slate-500"><tr><th className="px-3 py-3">Date</th><th className="px-3 py-3">Reference</th><th className="px-3 py-3">Description</th><th className="px-3 py-3 text-right">Debit</th><th className="px-3 py-3 text-right">Credit</th><th className="px-3 py-3 text-right">Running balance</th></tr></thead><tbody className="divide-y divide-slate-100">{(clientWorkspace.generalLedger.entries || []).map((entry, index) => <tr key={entry.journal_id + '-' + index}><td className="whitespace-nowrap px-3 py-3">{date(entry.date)}</td><td className="px-3 py-3">{entry.reference || entry.journal_id}</td><td className="px-3 py-3">{entry.description}</td><td className="px-3 py-3 text-right tabular-nums">{Number(entry.debit).toLocaleString()}</td><td className="px-3 py-3 text-right tabular-nums">{Number(entry.credit).toLocaleString()}</td><td className="px-3 py-3 text-right tabular-nums">{Number(entry.running_balance).toLocaleString()}</td></tr>)}</tbody></table></div>{!clientWorkspace.generalLedger.entries?.length && <p className="p-4 text-sm text-slate-500">No ledger activity exists for this account in the selected date range.</p>}</>}
            </section> : null}
            {clientWorkspace.errors?.length > 0 && <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Some client accounting data could not be loaded: {clientWorkspace.errors.map((item) => item.message).join('; ')}</div>}
            <p className="text-xs text-slate-500">All data above is fetched from the selected client organisation. Posting remains subject to the client's live grant and backend permissions.</p>
          </div>}
        </section>}
        {tab === 'banking' && <section className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Client bank reconciliation</h2><p className="mt-1 text-sm text-slate-500">Statement imports, matching and reconciliation are performed inside the selected client's tenant.</p></div>{selectedClient && <span className="rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800">{selectedClient.accepted_organization_name}</span>}</div>
            {!selectedClient || !clientWorkspace ? <div className="mt-4"><Empty title="Open a client workspace first" description="Banking data is loaded only after opening an active, owner-approved client relationship." /></div> : <>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">{clientWorkspace.bankAccounts.map((account) => {
                const balance = clientWorkspace.bankBalances.find((item) => item.id === account.id);
                return <div key={account.id} className="rounded-xl border border-slate-200 p-4"><p className="font-semibold">{account.name}</p><p className="mt-1 text-xs text-slate-500">{account.bank_name || account.kind} · {account.currency} · Ledger {account.ledger_account_code}</p><p className="mt-2 text-xs text-slate-500">{account.account_number ? `•••• ${account.account_number.slice(-4)}` : 'Cash/bank facility'}</p>{balance && <><p className="mt-3 text-lg font-semibold tabular-nums">{balance.base_currency} {Number(balance.ledger_balance_base_currency).toLocaleString()}</p><p className="mt-1 text-[11px] text-slate-500">{balance.unmatched_statement_transactions} unmatched · {balance.matched_not_reconciled_transactions} matched awaiting reconciliation · {balance.draft_reconciliations} open periods</p></>}</div>;
              })}</div>
              {(clientWorkspace.permissions.includes('banking.statement.import') || clientWorkspace.permissions.includes('*')) && <form onSubmit={importBankStatement} className="mt-5 space-y-3 rounded-xl border border-slate-200 p-4"><h3 className="text-sm font-semibold">Import bank statement</h3><label className="block text-xs font-medium text-slate-600">Bank account<select required value={bankImportAccountId} onChange={(e) => setBankImportAccountId(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Choose account</option>{clientWorkspace.bankAccounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.currency}</option>)}</select></label><label className="block text-xs font-medium text-slate-600">CSV statement<textarea required rows={5} value={bankCsvText} onChange={(e) => setBankCsvText(e.target.value)} placeholder={'date,description,amount,reference,id\n2026-01-05,Customer transfer,50000,REF-001,TX-001'} className="mt-1 block w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"/></label><p className="text-[11px] text-slate-500">Use the existing statement import format. Invalid rows are reported by the API and are not silently imported.</p><button disabled={busy || !bankImportAccountId || !bankCsvText.trim()} className="rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Import statement</button></form>}
            </>}
          </div>
          {selectedClient && clientWorkspace && <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5"><h3 className="font-semibold">Statement transactions</h3><p className="mt-1 text-xs text-slate-500">Match each statement movement to an exact posted ledger line. The backend validates date, account and signed amount.</p></div>
            {!clientWorkspace.bankTransactions.length ? <p className="p-5 text-sm text-slate-500">No statement transactions have been imported.</p> : <div className="divide-y divide-slate-100">{clientWorkspace.bankTransactions.map((transaction) => {
              const account = clientWorkspace.bankAccounts.find((item) => item.id === transaction.bank_account_id);
              const candidates = clientWorkspace.journals.filter((journal) => journal.status === 'posted' && journal.entry_date === transaction.date).flatMap((journal) => (journal.lines || []).filter((line) => line.account_id === account?.ledger_account_id && Number(line.base_debit) - Number(line.base_credit) === Number(transaction.amount)).map((line) => ({ ...line, journal })));
              return <div key={transaction.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"><div><p className="font-medium text-sm">{transaction.description || 'Bank transaction'}</p><p className="mt-1 text-xs text-slate-500">{account?.name || 'Bank account'} · {date(transaction.date)} · {transaction.reference || 'No reference'}</p><p className="mt-1 text-sm font-semibold tabular-nums">{Number(transaction.amount).toLocaleString()}</p></div><div className="flex flex-wrap items-center gap-2"><StatePill value={transaction.status}/>{transaction.status === 'unmatched' && (clientWorkspace.permissions.includes('banking.reconciliation.manage') || clientWorkspace.permissions.includes('*')) && <><select value={bankMatchSelections[transaction.id] || ''} onChange={(e) => setBankMatchSelections((current) => ({ ...current, [transaction.id]: e.target.value }))} className="max-w-[300px] rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs"><option value="">Select exact ledger match ({candidates.length})</option>{candidates.map((line) => <option key={line.id} value={line.id}>{line.journal.reference || line.journal.description} · {line.account_code} · {line.base_debit || line.base_credit}</option>)}</select><button disabled={busy || !bankMatchSelections[transaction.id]} onClick={() => matchBankTransaction(transaction)} className="rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Match</button></>}</div></div>;
            })}</div>}
          </div>}
          {selectedClient && clientWorkspace && (clientWorkspace.permissions.includes('banking.reconciliation.manage') || clientWorkspace.permissions.includes('*')) && <form onSubmit={createBankReconciliation} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h3 className="font-semibold">Create reconciliation period</h3><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-xs text-slate-600">Bank account<select required value={bankImportAccountId} onChange={(e) => setBankImportAccountId(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"><option value="">Choose account</option>{clientWorkspace.bankAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label><label className="text-xs text-slate-600">Start date<input required type="date" value={bankReconForm.start_date} onChange={(e) => setBankReconForm((current) => ({ ...current, start_date: e.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"/></label><label className="text-xs text-slate-600">End date<input required type="date" value={bankReconForm.end_date} onChange={(e) => setBankReconForm((current) => ({ ...current, end_date: e.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"/></label><label className="text-xs text-slate-600">Statement closing balance<input required type="number" step="0.0001" value={bankReconForm.statement_closing_balance} onChange={(e) => setBankReconForm((current) => ({ ...current, statement_closing_balance: e.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"/></label></div><button disabled={busy || !bankImportAccountId} className="mt-3 rounded-lg bg-violet-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Create reconciliation</button></form>}
          {selectedClient && clientWorkspace && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-5"><h3 className="font-semibold">Reconciliation history</h3></div>{!clientWorkspace.bankReconciliations.length ? <p className="p-5 text-sm text-slate-500">No reconciliation periods have been created.</p> : <div className="divide-y divide-slate-100">{clientWorkspace.bankReconciliations.map((reconciliation) => <div key={reconciliation.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium text-sm">{reconciliation.bank_account_name}</p><p className="mt-1 text-xs text-slate-500">{date(reconciliation.start_date)} – {date(reconciliation.end_date)} · Closing balance {Number(reconciliation.statement_closing_balance).toLocaleString()}</p></div><div className="flex items-center gap-2"><StatePill value={reconciliation.status}/>{reconciliation.status === 'draft' && (clientWorkspace.permissions.includes('banking.reconciliation.manage') || clientWorkspace.permissions.includes('*')) && <button disabled={busy} onClick={() => completeBankReconciliation(reconciliation)} className="rounded-lg border border-violet-200 px-3 py-2 text-xs font-semibold text-violet-700 disabled:opacity-50">Complete</button>}</div></div>)}</div>}</section>}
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
