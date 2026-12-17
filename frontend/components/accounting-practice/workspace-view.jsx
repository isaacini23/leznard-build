'use client';

import { Lock, Search, ShieldCheck, ArrowUpRight } from 'lucide-react';
import { StatusBadge } from '../shared/financial-visuals';

export default function AccountingPracticeWorkspaceView({
  isPracticeWorkspace, practiceData, dateRange, activeNav, setActiveNav,
  clientDirectorySearch, setClientDirectorySearch, clientTypeFilter, setClientTypeFilter,
  handleSelectWorkspace, handleAcceptInvite, handleDeclineInvite, handleAssignClientStaff
}) {
  return (
    <>
          {isPracticeWorkspace && (
            <>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
                      {practiceData.name}
                    </h1>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-200">
                      Accounting Firm Practice Workspace
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                      {practiceData.registrationNo}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Multi-client practice portfolio, review & reconciliation queue, invitations & staff governance • {dateRange}
                  </p>
                </div>

                {/* Practice Sub-Navigation Quick Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setActiveNav('practice_queue')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-purple-400 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Review Queue ({practiceData.reviewQueue.length})
                  </button>
                  <button
                    onClick={() => setActiveNav('practice_invitations')}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-emerald-500 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Client Invitations ({practiceData.pendingInvites.length})
                  </button>
                </div>
              </div>

              {/* Strict Client Data Isolation Notice Banner */}
              <div className="bg-purple-50/90 border border-purple-200/90 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-purple-950">
                <div className="flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-purple-700 shrink-0" />
                  <span>
                    <strong>Strict Ledger Isolation Enforced:</strong> Client financial statements and general ledgers are never consolidated into {practiceData.name}&apos;s workspace. Open any authorized client below to inspect or post within their isolated tenant.
                  </span>
                </div>
              </div>

              {/* Practice Operational KPIs (Never commingled client financials) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {practiceData.kpis.map((kpi, idx) => (
                  <div key={idx} className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                      <span>{kpi.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          kpi.positive ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {kpi.delta}
                      </span>
                    </div>
                    <div className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">{kpi.value}</div>
                    <div className="text-xs text-slate-500 mt-1">{kpi.subtext}</div>
                  </div>
                ))}
              </div>

              {/* 1. Client Company Directory Table */}
              {(activeNav === 'practice_overview' || activeNav === 'practice_clients') && (
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">Authorized Client Company Directory</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Enter a client&apos;s isolated workspace under the exact module & ledger permissions granted by the client owner.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={clientDirectorySearch}
                          onChange={(e) => setClientDirectorySearch(e.target.value)}
                          placeholder="Search client or partner..."
                          className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-48 sm:w-56 focus:outline-none focus:ring-2 focus:ring-purple-600"
                        />
                      </div>
                      <select
                        value={clientTypeFilter}
                        onChange={(e) => setClientTypeFilter(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none"
                      >
                        <option value="All">All Industries</option>
                        <option value="Real Estate">Real Estate</option>
                        <option value="Construction">Construction</option>
                        <option value="Trading">Trading & Logistics</option>
                      </select>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 px-5">Client Entity & Business Type</th>
                          <th className="py-3 px-4">Close Status</th>
                          <th className="py-3 px-4 text-right">Draft Journals</th>
                          <th className="py-3 px-4 text-right">Unreconciled</th>
                          <th className="py-3 px-4">Assigned Lead</th>
                          <th className="py-3 px-4">Granted Permission Scope</th>
                          <th className="py-3 px-5 text-right">Client Workspace</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {practiceData.clients
                          .filter((c) => {
                            const matchesQuery =
                              c.name.toLowerCase().includes(clientDirectorySearch.toLowerCase()) ||
                              c.assignedStaff.toLowerCase().includes(clientDirectorySearch.toLowerCase());
                            const matchesType =
                              clientTypeFilter === 'All' ||
                              (clientTypeFilter === 'Real Estate' && c.businessType.includes('Real Estate')) ||
                              (clientTypeFilter === 'Construction' && c.businessType.includes('Construction')) ||
                              (clientTypeFilter === 'Trading' &&
                                (c.businessType.includes('Trading') || c.businessType.includes('Logistics')));
                            return matchesQuery && matchesType;
                          })
                          .map((client) => (
                            <tr key={client.tenantId} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-4 px-5">
                                <div className="font-semibold text-slate-900 text-sm">{client.name}</div>
                                <div className="mt-1">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium border ${client.badgeColor}`}
                                  >
                                    {client.businessType}
                                  </span>
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                <span className="font-medium text-slate-800">{client.closeStatus}</span>
                                <div className="text-[11px] text-slate-400 mt-0.5">Updated {client.lastActivity}</div>
                              </td>
                              <td className="py-4 px-4 text-right tabular-nums">
                                <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 font-semibold">
                                  {client.draftEntries} drafts
                                </span>
                              </td>
                              <td className="py-4 px-4 text-right tabular-nums">
                                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold">
                                  {client.unreconciledLines} lines
                                </span>
                              </td>
                              <td className="py-4 px-4 text-slate-700 font-medium">{client.assignedStaff}</td>
                              <td className="py-4 px-4">
                                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                  {client.permissionLevel}
                                </span>
                              </td>
                              <td className="py-4 px-5 text-right">
                                <button
                                  onClick={() =>
                                    handleSelectWorkspace(client.tenantId, {
                                      firmName: practiceData.name,
                                      accountantName: client.assignedStaff,
                                      permissions: client.permissions,
                                      permissionLevel: client.permissionLevel
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                                >
                                  Open Client Workspace
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 2. Cross-Client Review & Reconciliation Queue */}
              {(activeNav === 'practice_overview' || activeNav === 'practice_queue') && (
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Cross-Client Review & Reconciliation Queue
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Operational tasks across authorized clients — click any item to jump straight into that client&apos;s ledger or bank feed
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-purple-800 bg-purple-50 px-2.5 py-1 rounded-full">
                      {practiceData.reviewQueue.length} Action Items
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {practiceData.reviewQueue.map((item) => {
                      const clientMeta = practiceData.clients.find((c) => c.tenantId === item.tenantId);
                      return (
                        <div
                          key={item.id}
                          className="p-4 px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs hover:bg-slate-50/70"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-purple-800">{item.id}</span>
                              <span className="font-semibold text-slate-900">{item.clientName}</span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                {item.category}
                              </span>
                              <StatusBadge status={item.priority} />
                            </div>
                            <p className="text-slate-600">{item.summary}</p>
                          </div>
                          <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0">
                            <div className="text-right">
                              <div className="font-medium text-slate-800">{item.assignee}</div>
                              <div className="text-[11px] text-slate-400">Due: {item.dueDate}</div>
                            </div>
                            <button
                              onClick={() =>
                                handleSelectWorkspace(
                                  item.tenantId,
                                  {
                                    firmName: practiceData.name,
                                    accountantName: item.assignee,
                                    permissions: clientMeta?.permissions || ['View Financial Reports'],
                                    permissionLevel: clientMeta?.permissionLevel || 'Audit Access'
                                  },
                                  item.targetNav
                                )
                              }
                              className="px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              Inspect in Client
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. Pending Client Invitations & Firm Staff Assignments Grid */}
              {(activeNav === 'practice_overview' ||
                activeNav === 'practice_invitations' ||
                activeNav === 'practice_staff') && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Pending Invitations */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">Pending Client Invitations</h3>
                        <p className="text-xs text-slate-500">Companies requesting external accounting access</p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800">
                        {practiceData.pendingInvites.length} Pending
                      </span>
                    </div>

                    {practiceData.pendingInvites.length === 0 ? (
                      <div className="p-6 text-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
                        All client practice invitations have been processed and added to your Client Directory.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {practiceData.pendingInvites.map((inv) => (
                          <div key={inv.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-sm text-slate-900">{inv.companyName}</div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  {inv.businessType} • Invited by {inv.invitedBy}
                                </div>
                              </div>
                              <span className="text-[11px] text-slate-400">{inv.sentAt}</span>
                            </div>
                            <div className="mt-2.5 text-xs text-slate-700 bg-white px-3 py-2 rounded-lg border border-slate-200/80">
                              <span className="font-medium">Requested Scope:</span> {inv.requestedScope}
                            </div>
                            <div className="mt-3 flex items-center gap-2">
                              <button
                                onClick={() => handleAcceptInvite(inv)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                              >
                                Accept Engagement
                              </button>
                              <button
                                onClick={() => handleDeclineInvite(inv)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Firm Staff & Client Assignments */}
                  <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs space-y-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">Practice Team & Client Assignments</h3>
                        <p className="text-xs text-slate-500">Assign partners & staff to specific client workspaces</p>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {practiceData.staff.map((member, idx) => {
                        const assignedCount = practiceData.clients.filter(
                          (c) => c.assignedStaff === member.name
                        ).length;
                        return (
                          <div key={idx} className="py-3 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-semibold text-slate-900">{member.name}</div>
                              <div className="text-slate-500 mt-0.5">{member.role}</div>
                            </div>
                            <div className="flex items-center gap-4 text-right tabular-nums">
                              <div>
                                <div className="font-semibold text-slate-800">{assignedCount} Clients</div>
                                <div className="text-slate-400">{member.openTasks} open tasks</div>
                              </div>
                              <span className="px-2.5 py-1 rounded-md bg-purple-50 text-purple-800 font-semibold">
                                {member.utilization}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Interactive Client-to-Partner Reassignment */}
                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Client Engagement Lead Assignment
                      </div>
                      {practiceData.clients.map((client) => (
                        <div
                          key={client.tenantId}
                          className="flex items-center justify-between gap-2 text-xs bg-slate-50 px-3 py-2 rounded-lg border border-slate-200/70"
                        >
                          <span className="font-medium text-slate-800 truncate">{client.name}</span>
                          <select
                            value={client.assignedStaff}
                            onChange={(e) => handleAssignClientStaff(client.tenantId, e.target.value)}
                            className="bg-white border border-slate-200 rounded px-2 py-1 text-xs text-slate-700 cursor-pointer"
                          >
                            {practiceData.staff.map((s) => (
                              <option key={s.name} value={s.name}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 4. Practice Governance & Settings */}
              {activeNav === 'practice_settings' && (
                <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-xs max-w-3xl space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Accounting Practice Governance & Security</h2>
                  <p className="text-xs text-slate-500">
                    Configure firm-wide audit trails, multi-tenant isolation policies, and client engagement defaults.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2">
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">Practice Legal Name</div>
                      <div className="font-semibold text-slate-900 mt-1">{practiceData.legalName}</div>
                    </div>
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">Chartered Practice License</div>
                      <div className="font-semibold text-slate-900 mt-1">{practiceData.registrationNo}</div>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950">
                    <strong>Tenant Boundary Policy:</strong> Staff members can only open client workspaces explicitly assigned to them and inherit the exact granular permissions approved by each client&apos;s company owner.
                  </div>
                </div>
              )}
            </>
          )}


    </>
  );
}
