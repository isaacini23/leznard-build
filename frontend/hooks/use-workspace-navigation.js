import { useMemo } from 'react';
import { MODULE_DEFINITIONS, PRACTICE_NAV } from '../config/workspace-navigation';

/**
 * Builds sidebar groups for the active demo workspace, respecting the
 * existing external-accountant permission filtering rules.
 */
export function useWorkspaceNavigation(isPracticeWorkspace, currentTenant, accountantSession) {
  return useMemo(() => {
    if (isPracticeWorkspace) {
      const grouped = {};
      PRACTICE_NAV.forEach((item) => {
        if (!grouped[item.section]) grouped[item.section] = [];
        grouped[item.section].push(item);
      });
      return grouped;
    }

    // Login and workspace selection render before a tenant is selected.
    if (!currentTenant) return {};

    // Filter enabled modules based on business type and active role/accountant permissions
    let allowedModules = [...currentTenant.enabledModules];
    if (accountantSession) {
      // External accountants see Dashboard + Financial & Accounting modules allowed by client owner
      allowedModules = allowedModules.filter((m) => {
        if (m === 'dashboard' || m === 'accounting') return true;
        if (m === 'banking') return accountantSession.permissions.includes('Reconcile Bank Feeds') || accountantSession.permissions.includes('View Financial Reports');
        if (m === 'invoices_bills') return accountantSession.permissions.includes('Review & Post Journals') || accountantSession.permissions.includes('Audit Project WIP & Journals') || accountantSession.permissions.includes('View Financial Reports');
        return false;
      });
    }

    const grouped = {};
    allowedModules.forEach((modKey) => {
      const def = MODULE_DEFINITIONS[modKey];
      if (!def) return;
      if (!grouped[def.section]) grouped[def.section] = [];
      grouped[def.section].push(def);
    });
    return grouped;
  }, [isPracticeWorkspace, currentTenant, accountantSession]);
}
