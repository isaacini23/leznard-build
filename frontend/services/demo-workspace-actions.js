// Demo workspace event handlers extracted from the dashboard route.
// The handler bodies intentionally retain their existing behavior and state-update logic.
import { formatCurrency } from '../components/shared/financial-visuals';

export function createDemoWorkspaceActions({
  tenants, isPracticeWorkspace, activeWorkspaceId, currentTenant,
  canAccountantReconcile, canAccountantCreateEntries,
  newDocType, newDocParty, newDocAmount, newDocDueDate,
  setTenants, setPracticeData, setActiveWorkspaceId, setAccountantSession,
  setSwitcherOpen, setMobileMenuOpen, setLedgerFilter, setLedgerSearch,
  setSelectedPropertyFilter, setAuthScreenMode, setActiveNav,
  setNewDocParty, setNewDocAmount, setQuickModalOpen, triggerToast
}) {
  // Switch between direct company workspaces or the Accounting Firm Practice
  const handleSelectWorkspace = (workspaceId, guestSession = null, initialNav = null) => {
    setActiveWorkspaceId(workspaceId);
    setAccountantSession(guestSession);
    setSwitcherOpen(false);
    setMobileMenuOpen(false);
    setLedgerFilter('All');
    setLedgerSearch('');
    setSelectedPropertyFilter('All');
    setAuthScreenMode('app');

    if (workspaceId === 'sterling-vance-practice') {
      setActiveNav(initialNav || 'practice_overview');
      triggerToast('Switched to Sterling & Vance LLP Independent Practice Portal');
    } else {
      setActiveNav(initialNav || 'dashboard');
      const targetName = tenants[workspaceId]?.name || workspaceId;
      if (guestSession) {
        triggerToast(`Opened ${targetName} in Practice Session (${guestSession.permissionLevel})`);
      } else {
        triggerToast(`Switched workspace to ${targetName}`);
      }
    }
  };

  // Toggle Bank Feed Reconciliation Match
  const handleToggleReconcile = (feedId) => {
    if (isPracticeWorkspace) return;
    if (!canAccountantReconcile) {
      triggerToast('Action restricted: Your external accountant role has Read-Only Audit permissions.');
      return;
    }
    setTenants((prev) => {
      const tenant = prev[activeWorkspaceId];
      const updatedFeed = tenant.bankFeed.map((item) =>
        item.id === feedId ? { ...item, matched: !item.matched } : item
      );
      return {
        ...prev,
        [activeWorkspaceId]: {
          ...tenant,
          bankFeed: updatedFeed
        }
      };
    });
    triggerToast('Bank feed reconciliation status updated in isolated ledger');
  };

  // Create New Invoice or Bill in Active Tenant
  const handleCreateDocument = (e) => {
    e.preventDefault();
    if (!newDocParty.trim() || !newDocAmount || isPracticeWorkspace) return;
    if (!canAccountantCreateEntries) {
      triggerToast('Action restricted: Write permissions not granted by client owner.');
      return;
    }
    const prefix = newDocType === 'Invoice' ? 'INV' : 'BILL';
    const code =
      activeWorkspaceId === 'vanguard-estates'
        ? 'VE'
        : activeWorkspaceId === 'apex-civil'
        ? 'AC'
        : activeWorkspaceId === 'horizon-logistics'
        ? 'HL'
        : 'MT';
    const newEntry = {
      id: `${prefix}-${code}-${Math.floor(1000 + Math.random() * 9000)}`,
      type: newDocType,
      party: newDocParty.trim(),
      date: '2026-12-02',
      dueDate: newDocDueDate,
      amount: parseFloat(newDocAmount),
      status: newDocType === 'Invoice' ? 'Unpaid' : 'Draft'
    };

    setTenants((prev) => ({
      ...prev,
      [activeWorkspaceId]: {
        ...prev[activeWorkspaceId],
        invoices: [newEntry, ...prev[activeWorkspaceId].invoices]
      }
    }));

    setNewDocParty('');
    setNewDocAmount('');
    setQuickModalOpen(false);
    triggerToast(`Created ${newEntry.id} (${formatCurrency(newEntry.amount)}) in ${currentTenant.name}`);
  };

  // Toggle External Accountant Permissions in Company Settings
  const handleToggleAccountantPerm = (perm) => {
    if (isPracticeWorkspace) return;
    setTenants((prev) => {
      const tenant = prev[activeWorkspaceId];
      const exists = tenant.accountantAccess.grantedPermissions.includes(perm);
      const updated = exists
        ? tenant.accountantAccess.grantedPermissions.filter((p) => p !== perm)
        : [...tenant.accountantAccess.grantedPermissions, perm];
      return {
        ...prev,
        [activeWorkspaceId]: {
          ...tenant,
          accountantAccess: {
            ...tenant.accountantAccess,
            grantedPermissions: updated
          }
        }
      };
    });
    triggerToast('Updated external accounting firm access permissions');
  };

  // Accept Pending Client Invitation in Firm Practice & Add to Active Directory
  const handleAcceptInvite = (invite) => {
    const newClientRecord = {
      tenantId: invite.tenantId,
      name: invite.companyName,
      businessType: invite.businessType,
      badgeColor: invite.badgeColor,
      closeStatus: 'Onboarding (100%)',
      draftEntries: 1,
      unreconciledLines: 1,
      overdueInvoices: 0,
      assignedStaff: 'Claire Vance, CPA',
      permissions: invite.permissions,
      permissionLevel: invite.permissionLevel,
      lastActivity: 'Just now'
    };

    setPracticeData((prev) => ({
      ...prev,
      pendingInvites: prev.pendingInvites.filter((i) => i.id !== invite.id),
      clients: [newClientRecord, ...prev.clients],
      kpis: prev.kpis.map((k, idx) =>
        idx === 0
          ? {
              ...k,
              value: `${prev.clients.length + 1} Active`,
              delta: '0 Pending'
            }
          : k
      )
    }));
    triggerToast(`Accepted engagement: ${invite.companyName} added to Client Directory`);
  };

  const handleDeclineInvite = (invite) => {
    setPracticeData((prev) => ({
      ...prev,
      pendingInvites: prev.pendingInvites.filter((i) => i.id !== invite.id)
    }));
    triggerToast(`Declined invitation from ${invite.companyName}`);
  };

  // Reassign Staff Partner to a Client in Practice Team View
  const handleAssignClientStaff = (tenantId, newStaffName) => {
    setPracticeData((prev) => ({
      ...prev,
      clients: prev.clients.map((c) =>
        c.tenantId === tenantId ? { ...c, assignedStaff: newStaffName } : c
      )
    }));
    triggerToast(`Assigned ${newStaffName} to client engagement`);
  };
  return { handleSelectWorkspace, handleToggleReconcile, handleCreateDocument, handleToggleAccountantPerm, handleAcceptInvite, handleDeclineInvite, handleAssignClientStaff };
}
