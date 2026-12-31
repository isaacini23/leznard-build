'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Database, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import PropertyManagementView from './property-management-view';
import ContactsManagementView from './workspace/contacts-management-view';
import RealEstateWorkflows from './workspace/real-estate-workflows';
import PropertyPerformanceView from './workspace/property-performance-view';
import FinancialOperationsView from './workspace/financial-operations-view';
import FinancialReportsView from './workspace/financial-reports-view';
import ConstructionManagementView from './workspace/construction-management-view';
import SubcontractorManagementView from './workspace/subcontractor-management-view';
import EngineeringTechnicalRecordsView from './workspace/engineering-technical-records-view';
import { rowsFrom, countFrom, labelFor, cellText } from '../utils/workspace-module';

const MODULE_ENDPOINTS = {
  properties: [
    { title: 'Properties', path: '/properties/', permission: 'properties.property.view' },
    { title: 'Units', path: '/units/', permission: 'properties.property.view' },
  ],
  tenancies: [
    { title: 'Tenancies', path: '/tenancies/', permission: 'properties.lease.view' },
  ],
  rent_mgmt: [
    { title: 'Rent receivables', path: '/reports/rent-owed/', permission: 'properties.lease.view' },
    { title: 'Rent reminders', path: '/reports/rent-reminders/', permission: 'properties.lease.view' },
  ],
  maintenance: [
    { title: 'Maintenance requests', path: '/maintenance/', permission: 'properties.maintenance.view' },
  ],
  invoices_bills: [
    { title: 'Sales invoices', path: '/sales-invoices/', permission: 'sales.invoice.view' },
    { title: 'Purchase bills', path: '/purchase-bills/', permission: 'purchases.bill.view' },
  ],
  banking: [
    { title: 'Bank accounts', path: '/bank-accounts/', permission: 'banking.account.view' },
    { title: 'Bank transactions', path: '/bank-transactions/', permission: 'banking.reconciliation.view' },
    { title: 'Bank reconciliations', path: '/bank-reconciliations/', permission: 'banking.reconciliation.view' },
  ],
  accounting: [
    { title: 'Chart of accounts', path: '/accounts/', permission: 'accounting.account.view' },
    { title: 'Journal entries', path: '/journals/', permission: 'accounting.journal.view' },
    { title: 'Account balances', path: '/reports/account-balances/', permission: 'accounting.ledger.view' },
  ],
  projects: [
    { title: 'Construction projects', path: '/projects/', permission: 'construction.project.view' },
  ],
  materials_stores: [
    { title: 'Inventory items', path: '/inventory/items/', permission: 'inventory.item.view' },
    { title: 'Stores', path: '/inventory/stores/', permission: 'inventory.store.view' },
    { title: 'Stock balances', path: '/inventory/stock-balances/', permission: 'inventory.stock.view' },
  ],
  inventory_trade: [
    { title: 'Inventory items', path: '/inventory/items/', permission: 'inventory.item.view' },
    { title: 'Stock balances', path: '/inventory/stock-balances/', permission: 'inventory.stock.view' },
    { title: 'Stock movements', path: '/inventory/stock-movements/', permission: 'inventory.stock.view' },
  ],
  settings: [
    { title: 'Organization profile', path: '/organizations/current/', permission: 'access.role.manage' },
    { title: 'Organization members', path: '/organization-members/', permission: 'access.role.manage' },
    { title: 'Member invitations', path: '/invitations/', permission: 'access.user.invite' },
    { title: 'Business type history', path: '/organizations/current/business-type-history/', permission: 'access.role.manage' },
  ],
};

const MODULE_DESCRIPTIONS = {
  properties: 'Property records belonging to the selected organization.',
  tenancies: 'Lease and tenancy records belonging to the selected organization.',
  rent_mgmt: 'Rent receivables and reminder data returned by the accounting API.',
  maintenance: 'Maintenance requests recorded for this organization.',
  invoices_bills: 'Sales invoices and purchase bills from the live document APIs.',
  banking: 'Bank accounts, imported transactions and reconciliation records.',
  accounting: 'The organization chart of accounts, journals and posted account balances.',
  projects: 'Construction projects registered by this organization.',
  boq_wbs: 'Bill of quantities and work-breakdown records grouped by construction project.',
  materials_stores: 'Inventory items, stores and stock balances.',
  subcontractors: 'Subcontract agreements grouped by construction project.',
  inventory_trade: 'Inventory items, stock balances and stock movements.',
  settings: 'Organization profile, membership and business-type history. Some records require administrator permissions.',
};

function DataSection({ section, onNavigate }) {
  const rows = section.rows || [];
  const columns = rows.length
    ? Object.keys(rows[0]).filter((key) => !['organization', 'organization_id'].includes(key)).slice(0, 6)
    : [];

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{section.title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{section.path}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-purple-50 px-2.5 py-1 text-xs font-medium text-purple-800">
            {section.total} {section.total === 1 ? 'record' : 'records'}
          </span>
          {(section.previous || section.next) && (
            <div className="flex items-center gap-1">
              <button type="button" disabled={!section.previous} onClick={() => onNavigate(section, section.previous)} className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 disabled:opacity-40">Previous</button>
              <button type="button" disabled={!section.next} onClick={() => onNavigate(section, section.next)} className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 disabled:opacity-40">Next</button>
            </div>
          )}
        </div>
      </div>

      {section.error ? (
        <div role="alert" className="flex items-start gap-2 p-4 text-sm text-rose-700">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span>{section.error}</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="px-5 py-9 text-center">
          <Database className="mx-auto text-slate-300" size={24} />
          <p className="mt-2 text-sm font-medium text-slate-700">No records found</p>
          <p className="mt-1 text-xs text-slate-500">The API returned an empty collection for this organization.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>{columns.map((column) => <th key={column} className="px-4 py-3 font-semibold">{labelFor(column)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, index) => (
                <tr key={row.id || row.uuid || index} className="align-top hover:bg-slate-50/70">
                  {columns.map((column) => (
                    <td key={column} className="max-w-[280px] px-4 py-3 text-slate-700">
                      <span className="block break-words">{cellText(row[column])}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {section.total > rows.length && !section.next && (
            <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500">
              Showing {rows.length} records returned by this API response out of {section.total}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function GenericWorkspaceModuleView({ organizationId, moduleId, title, permissions = [] }) {
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [fatalError, setFatalError] = useState('');

  const description = useMemo(
    () => MODULE_DESCRIPTIONS[moduleId] || 'Live records returned by the selected organization API.',
    [moduleId]
  );

  useEffect(() => {
    if (!organizationId || !moduleId) return undefined;
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setRefreshing(true);
      setFatalError('');
      setSections([]);

      try {
        if (moduleId === 'boq_wbs' || moduleId === 'subcontractors') {
          const projectResponse = await apiRequest('/projects/', {
            organizationId,
            signal: controller.signal,
          });
          const projects = rowsFrom(projectResponse);
          const nestedDefinitions = moduleId === 'boq_wbs'
            ? [
                { endpoint: 'boq', title: 'Bill of quantities' },
                { endpoint: 'wbs', title: 'Work breakdown' },
                { endpoint: 'valuations', title: 'Valuations' },
              ]
            : [{ endpoint: 'subcontracts', title: 'Subcontracts' }];
          const nestedResults = await Promise.all(projects.slice(0, 10).flatMap((project) =>
            nestedDefinitions.map(async ({ endpoint, title: nestedTitle }) => {
              if (!project.id) return {
                title: `${project.name || 'Project'} · ${nestedTitle}`,
                path: `/projects/{project}/${endpoint}/`,
                rows: [],
                total: 0,
                error: 'The project response did not include an ID, so its related records cannot be loaded.',
              };
              const path = `/projects/${project.id}/${endpoint}/`;
              try {
                const response = await apiRequest(path, { organizationId, signal: controller.signal });
                const rows = rowsFrom(response);
                return { title: `${project.name || 'Project'} · ${nestedTitle}`, path, rows, total: countFrom(response, rows), next: response?.next || null, previous: response?.previous || null };
              } catch (error) {
                return { title: `${project.name || 'Project'} · ${nestedTitle}`, path, rows: [], total: 0, error: error.message || 'Unable to load records.' };
              }
            })
          ));
          if (active) {
            const projectRows = projects.length
              ? [{ title: 'Construction projects', path: '/projects/', rows: projects, total: countFrom(projectResponse, projects), next: projectResponse?.next || null, previous: projectResponse?.previous || null }]
              : [{ title: 'Construction projects', path: '/projects/', rows: [], total: 0 }];
            setSections([...projectRows, ...nestedResults]);
          }
          return;
        }

        const endpoints = (MODULE_ENDPOINTS[moduleId] || []).filter((endpoint) =>
          !endpoint.permission || permissions.includes('*') || permissions.includes(endpoint.permission)
        );
        if (!endpoints.length) {
          if (active) setFatalError('Your current organization role does not include a view permission for this module.');
          return;
        }

        const results = await Promise.all(endpoints.map(async (endpoint) => {
          try {
            const response = await apiRequest(endpoint.path, {
              organizationId,
              signal: controller.signal,
            });
            const rows = rowsFrom(response);
            return { title: endpoint.title, path: endpoint.path, rows, total: countFrom(response, rows), next: response?.next || null, previous: response?.previous || null };
          } catch (error) {
            return { title: endpoint.title, path: endpoint.path, rows: [], total: 0, error: error.message || 'Unable to load records.' };
          }
        }));
        if (active) setSections(results);
      } catch (error) {
        if (active && error.name !== 'AbortError') {
          setFatalError(error.message || 'Unable to load this module.');
        }
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [organizationId, moduleId, permissions, refreshKey]);

  const navigatePage = async (section, targetUrl) => {
    if (!targetUrl) return;
    setRefreshing(true);
    try {
      // Keep the request on the configured API base; reuse only the pagination query.
      const query = new URL(targetUrl, window.location.origin).search;
      const response = await apiRequest(`${section.path}${query}`, { organizationId });
      const rows = rowsFrom(response);
      setSections((current) => current.map((item) => item.title === section.title && item.path === section.path
        ? { ...item, rows, total: countFrom(response, rows), next: response?.next || null, previous: response?.previous || null, error: '' }
        : item));
    } catch (error) {
      setSections((current) => current.map((item) => item.title === section.title && item.path === section.path
        ? { ...item, error: error.message || 'Unable to load this page of records.' }
        : item));
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{title || 'Workspace module'}</h1>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
          <p className="mt-1 text-xs text-slate-400">Live organization data · Read-only view</p>
        </div>
        <button
          type="button"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={refreshing || loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          Refresh records
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading records from the selected organization…</div>
      ) : fatalError ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{fatalError}</div>
      ) : (
        <>
          {sections.some((section) => section.error) && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              Some endpoints could not be loaded. This may be due to your organization role or the endpoint not being enabled for this company.
            </div>
          )}
          {sections.map((section) => <DataSection key={section.path + section.title} section={section} onNavigate={navigatePage} />)}
          <p className="text-[11px] text-slate-400">This view does not create, edit, post or delete records. Those workflows will be enabled only after their forms and permission checks are connected.</p>
        </>
      )}
    </div>
  );
}
export default function WorkspaceModuleView({ organizationId, moduleId, title, permissions = [] }) {
  if (moduleId === 'contacts') {
    return <ContactsManagementView organizationId={organizationId} title={title} permissions={permissions} />;
  }
  if (moduleId === 'properties') {
    return (
      <div className="space-y-6">
        <PropertyManagementView organizationId={organizationId} title={title} permissions={permissions} />
        <PropertyPerformanceView organizationId={organizationId} permissions={permissions} />
      </div>
    );
  }
  if (moduleId === 'tenancies' || moduleId === 'rent_mgmt') {
    return <RealEstateWorkflows organizationId={organizationId} moduleId={moduleId} title={title} permissions={permissions} />;
  }
  if (moduleId === 'accounting') {
    return <FinancialReportsView organizationId={organizationId} permissions={permissions} />;
  }
  if (moduleId === 'projects') {
    return <ConstructionManagementView organizationId={organizationId} title={title} permissions={permissions} />;
  }
  if (moduleId === 'subcontractors') {
    return <SubcontractorManagementView organizationId={organizationId} permissions={permissions} />;
  }
  if (moduleId === 'boq_wbs') {
    return <div className="space-y-6"><GenericWorkspaceModuleView organizationId={organizationId} moduleId={moduleId} title={title} permissions={permissions} /><EngineeringTechnicalRecordsView organizationId={organizationId} title="Civil engineering technical records" permissions={permissions} /></div>;
  }
  if (moduleId === 'invoices_bills' || moduleId === 'banking') {
    return <FinancialOperationsView organizationId={organizationId} moduleId={moduleId} title={title} permissions={permissions} />;
  }
  return <GenericWorkspaceModuleView organizationId={organizationId} moduleId={moduleId} title={title} permissions={permissions} />;
}
