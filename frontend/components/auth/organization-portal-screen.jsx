'use client';

import Link from 'next/link';
import { apiRequest } from '../../lib/api';
import { Building2, ArrowUpRight } from 'lucide-react';

export default function OrganizationPortalScreen({
  loginError, setLoginError, currentUser,
  setCurrentUser, setOrganizations, setSelectedOrganization,
  setActiveWorkspaceId, setWorkspaceSummary, setAuthScreenMode,
  organizations, openOrganizationWorkspace
}) {
  return (
      <div className="min-h-screen bg-[#F7F8FA] font-sans text-slate-900 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#19112B] text-white flex items-center justify-center font-bold">
              L
            </div>
            <span className="font-bold tracking-wider text-slate-900">LEZNARD</span>
            <span className="text-slate-300">|</span>
            <span className="text-xs font-medium text-slate-500">Organization & Practice Directory</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">{currentUser?.email || ''}</span>
            <button
              onClick={async () => {
                setLoginError('');
                try {
                  await apiRequest('/logout/', { method: 'POST' });
                  window.sessionStorage.removeItem('leznard:selectedOrganizationId');
                  setCurrentUser(null);
                  setOrganizations([]);
                  setSelectedOrganization(null);
                  setActiveWorkspaceId(null);
                  setWorkspaceSummary(null);
                  setAuthScreenMode('login');
                } catch (error) {
                  setLoginError(error.message || 'Sign out failed. Your session is still active.');
                }
              }}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-white cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="max-w-5xl w-full mx-auto px-6 py-12">
          {loginError && <p role="alert" className="mb-5 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{loginError}</p>}
          <div className="mb-8">
            <h1 className="text-2xl font-semibold text-slate-900">Select a Workspace</h1>
            <p className="text-sm text-slate-500 mt-1">
              Operating businesses and Accounting Firm Practices are architecturally separated. Select an isolated workspace below.
            </p>
          </div>

          <div className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Your authorized organizations
          </div>
          {organizations.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
              <Building2 className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-900">No organizations available</h3>
              <p className="text-sm text-slate-500 mt-1">Your account does not currently have an active organization membership.</p>
              <Link href="/tenant-portal" className="mt-4 inline-flex rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800">Open tenant portal</Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {organizations.map((org) => (
                <button
                  key={org.id}
                  type="button"
                  onClick={() => openOrganizationWorkspace(org)}
                  className="bg-white rounded-xl border border-slate-200 hover:border-purple-500 p-5 shadow-xs hover:shadow-md transition-all text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[11px] font-medium px-2.5 py-1 rounded-full border bg-purple-50 text-purple-800 border-purple-200">
                      <Building2 className="w-3.5 h-3.5" /> Organization workspace
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-slate-400" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-4">{org.name}</h3>
                  <p className="text-xs text-slate-500 mt-1">Open your isolated company workspace</p>
                  <div className="mt-5 pt-4 border-t border-slate-100 text-xs font-semibold text-purple-700">Open workspace →</div>
                </button>
              ))}
            </div>
          )}
        </main>
      </div>
    );
}
