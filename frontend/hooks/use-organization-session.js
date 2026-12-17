// Owns authenticated-session restoration and organization workspace loading.
// Existing API paths, permission filtering, error handling and session-storage behavior are preserved.
import { useEffect } from 'react';
import { apiRequest } from '../lib/api';
import { WORKSPACE_METRIC_DEFINITIONS } from '../config/business-workspaces';
import { countApiRecords } from '../utils/api-data';

export function useOrganizationSession({
  setSelectedOrganization, setActiveWorkspaceId, setActiveNav,
  setWorkspaceLoading, setWorkspaceSummary, setAuthScreenMode,
  setLoginError, setCurrentUser, setOrganizations, setAuthChecking
}) {
  async function openOrganizationWorkspace(org) {
    setSelectedOrganization(org);
    setActiveWorkspaceId(org.id);
    setActiveNav('dashboard');
    setWorkspaceLoading(true);
    setWorkspaceSummary(null);
    setAuthScreenMode('connected');
    setLoginError('');
    window.sessionStorage.setItem('leznard:selectedOrganizationId', String(org.id));



    try {
      const me = await apiRequest('/me/', { organizationId: org.id });
      const permissions = me.permissions || [];
      const canManageOrganization = permissions.includes('*') || permissions.includes('access.role.manage');
      const specs = (WORKSPACE_METRIC_DEFINITIONS[org.business_type] || WORKSPACE_METRIC_DEFINITIONS.other).filter((item) =>
        !item.permission || permissions.includes('*') || permissions.includes(item.permission)
      );
      const requests = await Promise.allSettled([
        canManageOrganization
          ? apiRequest('/organizations/current/', { organizationId: org.id })
          : Promise.resolve(null),
        ...specs.map((item) => apiRequest(item.path, { organizationId: org.id }))
      ]);
      const profileResult = requests[0];
      const apiErrors = [];
      const metrics = specs.map((spec, index) => {
        const result = requests[index + 1];
        if (result.status === 'rejected') {
          apiErrors.push({ endpoint: spec.path, message: result.reason?.message || 'Request failed' });
          return { key: spec.key, label: spec.label, value: null };
        }
        return { key: spec.key, label: spec.label, value: countApiRecords(result.value) };
      });
      if (profileResult.status === 'rejected') {
        apiErrors.push({ endpoint: '/organizations/current/', message: profileResult.reason?.message || 'Request failed' });
      }
      setWorkspaceSummary({
        me,
        profile: profileResult.status === 'fulfilled' ? profileResult.value : null,
        apiErrors,
        metrics
      });
    } catch (error) {
      setWorkspaceSummary({ error: error.message || 'Unable to load this organization.' });
    } finally {
      setWorkspaceLoading(false);
    }
  }
  // Restore the authenticated session and the last selected organization.
  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const result = await apiRequest('/me/');
        if (!active) return;
        const memberships = result.organizations || [];
        setCurrentUser({ email: result.email, full_name: result.full_name });
        setOrganizations(memberships);

        const savedOrganizationId = window.sessionStorage.getItem('leznard:selectedOrganizationId');
        const savedOrganization = memberships.find((org) => String(org.id) === savedOrganizationId);
        if (savedOrganization) {
          await openOrganizationWorkspace(savedOrganization);
        } else {
          window.sessionStorage.removeItem('leznard:selectedOrganizationId');
          setAuthScreenMode('portal');
        }
      } catch (error) {
        if (error.status !== 401 && error.status !== 403) {
          setLoginError(error.message || 'Unable to restore your Leznard session.');
        }
        window.sessionStorage.removeItem('leznard:selectedOrganizationId');
      } finally {
        if (active) setAuthChecking(false);
      }
    }
    restoreSession();
    return () => { active = false; };
  }, []);
  return { openOrganizationWorkspace };
}
