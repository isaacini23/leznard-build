'use client';

import { apiRequest } from '../lib/api';
import { formatCurrency, StatusBadge, FinancialBarChart } from '../components/shared/financial-visuals';
import { useToast } from '../hooks/use-toast';
import { INITIAL_TENANTS, ACCOUNTING_FIRM_PRACTICE } from '../data/demo-workspaces';
import { MODULE_DEFINITIONS } from '../config/workspace-navigation';
import { BUSINESS_TYPE_LABELS, BUSINESS_MODULES, MODULE_PERMISSIONS, WORKSPACE_METRIC_DEFINITIONS } from '../config/business-workspaces';
import { useWorkspaceNavigation } from '../hooks/use-workspace-navigation';
import { useOrganizationSession } from '../hooks/use-organization-session';
import { createDemoWorkspaceActions } from '../services/demo-workspace-actions';
import { countApiRecords } from '../utils/api-data';
import { formatCount } from '../utils/formatters';
import WorkspaceModuleView from '../components/workspace-module-view';
import LoginScreen from '../components/auth/login-screen';
import OrganizationPortalScreen from '../components/auth/organization-portal-screen';
import AccountingPracticeWorkspaceView from '../components/accounting-practice/workspace-view';
import CompanyDashboardOverview from '../components/workspace/company-dashboard-overview';
import RealEstateOperationsView from '../components/workspace/real-estate-operations-view';
import ConstructionOperationsView from '../components/workspace/construction-operations-view';
import InventoryOperationsView from '../components/workspace/inventory-operations-view';
import CompanyOperationsViews from '../components/workspace/company-operations-views';
import Link from 'next/link';
import React, { useState, useEffect } from 'react';
import {
  Building2,
  HardHat,
  Briefcase,
  Calculator,
  LayoutDashboard,
  Home,
  Users,
  Key,
  Receipt,
  Wrench,
  UserCheck,
  FileText,
  Landmark,
  BookOpen,
  BarChart3,
  Settings,
  Layers,
  ClipboardList,
  Compass,
  Package,
  Warehouse,
  Truck,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ChevronRight,
  Search,
  Bell,
  Plus,
  ShieldCheck,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  Download,
  Check,
  X,
  Menu,
  LogOut,
  ExternalLink,
  AlertCircle,
  Clock,
  SlidersHorizontal,
  ArrowLeftRight,
  Lock,
  Eye,
  Edit3,
  CheckSquare,
  FolderKanban,
  Sparkles,
  Building,
  MapPin,
  Calendar,
  CreditCard,
  FileSpreadsheet,
  UserPlus,
  RefreshCw,
  ChevronLeft
} from 'lucide-react';

// ============================================================================
// 1. MULTI-TENANT ISOLATED DATA ARCHITECTURE (LEZNARD DESIGN SYSTEM)
// ============================================================================

// ============================================================================
// 4. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  // Tenant & Workspace State
  const [tenants, setTenants] = useState(INITIAL_TENANTS);
  const [practiceData, setPracticeData] = useState(ACCOUNTING_FIRM_PRACTICE);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedOrganization, setSelectedOrganization] = useState(null);
  const [workspaceSummary, setWorkspaceSummary] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeNav, setActiveNav] = useState('dashboard');

  // Accountant Guest Session State (when entering a client workspace from Sterling & Vance LLP)
  const [accountantSession, setAccountantSession] = useState(null);
  // e.g. { firmName: 'Sterling & Vance LLP', accountantName: 'Claire Vance, CPA', permissions: [...], permissionLevel: '...' }

  // Auth / Portal Screen Preview Mode ('app' | 'portal' | 'login')
  const [authScreenMode, setAuthScreenMode] = useState('login');

  // UI Controls
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [dateRange, setDateRange] = useState('Dec 1 – Dec 31, 2026');
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const { toastMessage, triggerToast } = useToast();

  // Table Filters & Pagination
  const [ledgerFilter, setLedgerFilter] = useState('All');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [reportTab, setReportTab] = useState('pnl');
  const [selectedPropertyFilter, setSelectedPropertyFilter] = useState('All');
  const [clientDirectorySearch, setClientDirectorySearch] = useState('');
  const [clientTypeFilter, setClientTypeFilter] = useState('All');

  // New Invoice / Bill Form State
  const [newDocType, setNewDocType] = useState('Invoice');
  const [newDocParty, setNewDocParty] = useState('');
  const [newDocAmount, setNewDocAmount] = useState('');
  const [newDocDueDate, setNewDocDueDate] = useState('2026-12-20');

  const isPracticeWorkspace = activeWorkspaceId === 'sterling-vance-practice';
  const currentTenant = !isPracticeWorkspace ? tenants[activeWorkspaceId] : null;
  const isAccountantReadOnly = Boolean(
    accountantSession &&
      !accountantSession.permissions.includes('Review & Post Journals') &&
      !accountantSession.permissions.includes('Audit Project WIP & Journals') &&
      !accountantSession.permissions.includes('Reconcile Bank Feeds')
  );
  const canAccountantReconcile = Boolean(
    !accountantSession || accountantSession.permissions.includes('Reconcile Bank Feeds')
  );
  const canAccountantCreateEntries = Boolean(
    !accountantSession ||
      accountantSession.permissions.includes('Review & Post Journals') ||
      accountantSession.permissions.includes('Audit Project WIP & Journals')
  );

  const {
    handleSelectWorkspace,
    handleToggleReconcile,
    handleCreateDocument,
    handleToggleAccountantPerm,
    handleAcceptInvite,
    handleDeclineInvite,
    handleAssignClientStaff
  } = createDemoWorkspaceActions({
    tenants, isPracticeWorkspace, activeWorkspaceId, currentTenant,
    canAccountantReconcile, canAccountantCreateEntries,
    newDocType, newDocParty, newDocAmount, newDocDueDate,
    setTenants, setPracticeData, setActiveWorkspaceId, setAccountantSession,
    setSwitcherOpen, setMobileMenuOpen, setLedgerFilter, setLedgerSearch,
    setSelectedPropertyFilter, setAuthScreenMode, setActiveNav,
    setNewDocParty, setNewDocAmount, setQuickModalOpen, triggerToast
  });

  const sidebarGroups = useWorkspaceNavigation(isPracticeWorkspace, currentTenant, accountantSession);

  // Keyboard shortcut Cmd+K / Ctrl+K for Search
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const { openOrganizationWorkspace } = useOrganizationSession({
    setSelectedOrganization, setActiveWorkspaceId, setActiveNav,
    setWorkspaceLoading, setWorkspaceSummary, setAuthScreenMode,
    setLoginError, setCurrentUser, setOrganizations, setAuthChecking
  });

  // ==========================================================================
  // 5. AUTHENTICATION & ORGANIZATION PORTAL SCREENS (LOGIN & WORKSPACE PICKER)
  // ==========================================================================

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-sm text-slate-500">
        Checking your secure Leznard session…
      </div>
    );
  }

  if (authScreenMode === 'login') {
    return <LoginScreen
      loginEmail={loginEmail} setLoginEmail={setLoginEmail}
      loginPassword={loginPassword} setLoginPassword={setLoginPassword}
      loginError={loginError} loginBusy={loginBusy}
      setLoginBusy={setLoginBusy} setLoginError={setLoginError}
      setCurrentUser={setCurrentUser} setOrganizations={setOrganizations}
      setAuthScreenMode={setAuthScreenMode}
    />;
  }

  if (authScreenMode === 'portal') {
    return <OrganizationPortalScreen
      loginError={loginError} setLoginError={setLoginError} currentUser={currentUser}
      setCurrentUser={setCurrentUser} setOrganizations={setOrganizations}
      setSelectedOrganization={setSelectedOrganization}
      setActiveWorkspaceId={setActiveWorkspaceId} setWorkspaceSummary={setWorkspaceSummary}
      setAuthScreenMode={setAuthScreenMode} organizations={organizations}
      openOrganizationWorkspace={openOrganizationWorkspace}
    />;
  }

  if (authScreenMode === 'connected') {
    const metrics = workspaceSummary?.metrics || [];
    const businessType = workspaceSummary?.profile?.business_type || selectedOrganization?.business_type || 'general_business';
    const permissions = workspaceSummary?.me?.permissions || [];
    const visibleModules = (BUSINESS_MODULES[businessType] || BUSINESS_MODULES.other).filter((key) => {
      const required = MODULE_PERMISSIONS[key];
      return !required || permissions.includes('*') || required.some((permission) => permissions.includes(permission));
    });
    const groups = visibleModules.reduce((acc,key) => {
      const item = MODULE_DEFINITIONS[key];
      if (item) (acc[item.section] ||= []).push(item);
      return acc;
    }, {});
    const activeModule = Object.values(groups).flat().find(item => item.id === activeNav);
    const profile = workspaceSummary?.profile || {};
    const orgName = selectedOrganization?.name || profile.name || 'Organization workspace';
    const countText = formatCount;
    const businessIcon = businessType === 'real_estate' ? <Building2 className="w-4 h-4 text-purple-200" /> : businessType === 'construction' ? <HardHat className="w-4 h-4 text-amber-300" /> : businessType === 'accounting_firm' ? <Calculator className="w-4 h-4 text-emerald-300" /> : <Briefcase className="w-4 h-4 text-emerald-300" />;

    return (
      <div className="min-h-screen bg-[#F7F8FA] text-slate-900 font-sans flex overflow-x-hidden">
        {mobileMenuOpen && <button aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden" />}
        <aside className={`fixed lg:static inset-y-0 left-0 z-50 bg-[#19112B] text-white flex flex-col transition-all duration-200 border-r border-purple-950/80 ${sidebarCollapsed ? 'w-20' : 'w-64'} ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
          <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2.5"><div className="w-8 h-8 rounded-lg bg-purple-600 flex items-center justify-center font-bold">L</div>{!sidebarCollapsed && <span className="font-bold tracking-wider">LEZNARD</span>}</div>
            <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="hidden lg:flex p-1.5 rounded-lg text-purple-300 hover:text-white hover:bg-white/10" title="Collapse or expand sidebar"><ChevronLeft className={`w-4 h-4 ${sidebarCollapsed ? 'rotate-180' : ''}`} /></button>
            <button onClick={() => setMobileMenuOpen(false)} className="lg:hidden p-1.5 text-purple-300"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-3 border-b border-white/10">
            <button onClick={() => { setWorkspaceSummary(null); setAuthScreenMode('portal'); setActiveNav('dashboard'); }} className="w-full border border-white/10 rounded-xl p-2.5 flex items-center gap-2.5 bg-white/[0.07] hover:bg-white/[0.12] text-left">
              <div className="w-8 h-8 rounded-lg border border-purple-400/30 bg-purple-600/40 flex items-center justify-center shrink-0">{businessIcon}</div>
              {!sidebarCollapsed && <div className="min-w-0 flex-1"><div className="text-xs font-semibold text-white truncate">{orgName}</div><div className="text-[11px] text-purple-300/80 truncate">{BUSINESS_TYPE_LABELS[businessType] || BUSINESS_TYPE_LABELS.other}</div></div>}
              {!sidebarCollapsed && <ChevronDown className="w-4 h-4 text-purple-300" />}
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {Object.entries(groups).map(([section,items]) => <div key={section}>
              {!sidebarCollapsed && <div className="px-2.5 mb-2 text-[10px] font-semibold uppercase tracking-wider text-purple-300/60">{section}</div>}
              <div className="space-y-1">{items.map(item => { const Icon=item.icon; return <button key={item.id} onClick={() => {setActiveNav(item.id);setMobileMenuOpen(false);}} title={sidebarCollapsed ? item.label : undefined} className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium text-left ${activeNav===item.id?'bg-purple-600 text-white shadow-xs':'text-purple-200/80 hover:text-white hover:bg-white/[0.07]'}`}><Icon className="w-4 h-4 shrink-0" />{!sidebarCollapsed && <span>{item.label}</span>}</button>;})}</div>
            </div>)}
          </nav>
          <div className="p-3 border-t border-white/10"><div className="flex items-center gap-2.5 px-2 py-2"><div className="w-8 h-8 rounded-full bg-purple-700 flex items-center justify-center text-xs font-semibold">{(currentUser?.full_name || currentUser?.email || 'U').slice(0,1).toUpperCase()}</div>{!sidebarCollapsed && <div className="min-w-0"><div className="text-xs text-white font-medium truncate">{currentUser?.full_name || 'Leznard user'}</div><div className="text-[11px] text-purple-300/70 truncate">{currentUser?.email || ''}</div></div>}</div></div>
        </aside>

        <div className="min-w-0 flex-1 flex flex-col">
          <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0"><button onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600"><Menu className="w-4 h-4" /></button><div className="min-w-0"><p className="text-xs text-slate-500">Organization workspace</p><p className="text-sm font-semibold truncate">{orgName}</p></div></div>
            <div className="flex items-center gap-2 shrink-0">
              {businessType === 'accounting_firm' && <Link href="/accounting-practice" className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-800 hover:bg-purple-100">Open firm workspace</Link>}
              <button onClick={() => {setWorkspaceSummary(null);setAuthScreenMode('portal');setActiveNav('dashboard');}} className="text-xs font-medium text-slate-600 px-3 py-2 rounded-lg border border-slate-200 bg-white">Switch workspace</button>
              <button onClick={async()=>{setLoginError('');try{await apiRequest('/logout/',{method:'POST'});window.sessionStorage.removeItem('leznard:selectedOrganizationId');setCurrentUser(null);setOrganizations([]);setSelectedOrganization(null);setActiveWorkspaceId(null);setWorkspaceSummary(null);setAuthScreenMode('login');}catch(error){setLoginError(error.message||'Sign out failed. Your session is still active.');}}} className="text-xs font-medium text-white bg-purple-700 hover:bg-purple-800 rounded-lg px-3 py-2">Sign out</button>
            </div>
          </header>
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
            {loginError && <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{loginError}</p>}
            {workspaceLoading ? <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">Loading organization data…</div> : workspaceSummary?.error ? <div role="alert" className="bg-rose-50 border border-rose-200 rounded-xl p-5 text-sm text-rose-800">{workspaceSummary.error}</div> : activeNav === 'dashboard' ? <>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4"><div><div className="flex flex-wrap items-center gap-2.5"><h1 className="text-xl sm:text-2xl font-semibold">{orgName}</h1><span className="px-2.5 py-0.5 rounded-full text-xs font-medium border bg-purple-100 text-purple-800 border-purple-200">{BUSINESS_TYPE_LABELS[businessType] || BUSINESS_TYPE_LABELS.other}</span></div><p className="text-xs sm:text-sm text-slate-500 mt-1">{profile.legal_name || orgName} • Isolated organization workspace</p></div><span className="text-xs text-slate-500">Live data from your selected organization</span></div>
              {workspaceSummary?.apiErrors?.length>0 && <div role="status" className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900"><p className="font-semibold">Some organization data could not be loaded.</p><ul className="list-disc pl-5 mt-2 space-y-1">{workspaceSummary.apiErrors.map(item=><li key={item.endpoint}>{item.endpoint}: {item.message}</li>)}</ul></div>}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">{metrics.map(({key,label,value})=><div key={key} className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs"><p className="text-xs font-medium text-slate-500">{label}</p><p className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">{countText(value)}</p><p className="text-xs text-slate-400 mt-1">Records in this organization</p></div>)}</section>
              <section className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs"><h2 className="text-sm font-semibold">Organization details</h2><dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 text-sm"><div><dt className="text-xs text-slate-500">Legal name</dt><dd className="font-medium mt-1">{profile.legal_name||'—'}</dd></div><div><dt className="text-xs text-slate-500">Country</dt><dd className="font-medium mt-1">{profile.country||'—'}</dd></div><div><dt className="text-xs text-slate-500">Base currency</dt><dd className="font-medium mt-1">{profile.base_currency||'—'}</dd></div><div><dt className="text-xs text-slate-500">Fiscal year starts</dt><dd className="font-medium mt-1">{profile.fiscal_year_start_month?`Month ${profile.fiscal_year_start_month}`:'—'}</dd></div></dl></div><div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs"><h2 className="text-sm font-semibold">Access & security</h2><p className="text-xs text-slate-500 mt-2">Your workspace is isolated by the selected organization context.</p><p className="text-xs text-slate-500 mt-4">Permissions returned by the API</p><div className="flex flex-wrap gap-1.5 mt-2">{(workspaceSummary?.me?.permissions||[]).length?workspaceSummary.me.permissions.map(permission=><span key={permission} className="text-[11px] rounded-md bg-purple-50 text-purple-800 border border-purple-100 px-2 py-1">{permission}</span>):<span className="text-xs text-slate-400">No permission details returned</span>}</div></div></section>
            </> : <WorkspaceModuleView organizationId={selectedOrganization?.id} moduleId={activeNav} title={activeModule?.label} permissions={permissions} />}
          </main>
        </div>
      </div>
    );
  }

  const filteredLedger = !isPracticeWorkspace
    ? currentTenant.invoices.filter((item) => {
        const matchesType =
          ledgerFilter === 'All' ||
          (ledgerFilter === 'Invoices' && item.type === 'Invoice') ||
          (ledgerFilter === 'Bills' && item.type === 'Bill') ||
          (ledgerFilter === 'Overdue' && item.status === 'Overdue');
        const matchesQuery =
          item.id.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
          item.party.toLowerCase().includes(ledgerSearch.toLowerCase());
        return matchesType && matchesQuery;
      })
    : [];

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 font-sans flex overflow-x-hidden">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden"
        />
      )}

      {/* ==================================================================== */}
      {/* DEEP VIOLET SIDEBAR NAVIGATION                                       */}
      {/* ==================================================================== */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 bg-[#19112B] text-white flex flex-col transition-all duration-200 border-r border-purple-950/80 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-purple-600 flex items-center justify-center font-bold text-base shrink-0 shadow-xs">
              L
            </div>
            {!sidebarCollapsed && (
              <span className="font-bold tracking-wider text-base text-white">LEZNARD</span>
            )}
          </div>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden lg:flex p-1.5 rounded-lg text-purple-300 hover:text-white hover:bg-white/10 cursor-pointer"
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            <ChevronLeft className={`w-4 h-4 transition-transform ${sidebarCollapsed ? 'rotate-180' : ''}`} />
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-purple-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* MULTI-COMPANY & PRACTICE SWITCHER DROPDOWN */}
        <div className="p-3 border-b border-white/10 relative">
          <button
            onClick={() => setSwitcherOpen(!switcherOpen)}
            className={`w-full border rounded-xl p-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left ${
              isPracticeWorkspace
                ? 'bg-emerald-950/60 hover:bg-emerald-900/60 border-emerald-500/40'
                : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/10'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 text-white ${
                  isPracticeWorkspace
                    ? 'bg-emerald-600/40 border-emerald-400/40'
                    : 'bg-purple-600/40 border-purple-400/30'
                }`}
              >
                {isPracticeWorkspace ? (
                  <Calculator className="w-4 h-4 text-emerald-300" />
                ) : currentTenant.type === 'real_estate' ? (
                  <Building2 className="w-4 h-4 text-purple-200" />
                ) : currentTenant.type === 'construction' ? (
                  <HardHat className="w-4 h-4 text-amber-300" />
                ) : (
                  <Briefcase className="w-4 h-4 text-emerald-300" />
                )}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">
                    {isPracticeWorkspace ? practiceData.name : currentTenant.name}
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      isPracticeWorkspace ? 'text-emerald-300 font-medium' : 'text-purple-300/80'
                    }`}
                  >
                    {isPracticeWorkspace ? 'Practice Portal • Multi-Client' : currentTenant.typeLabel}
                  </div>
                </div>
              )}
            </div>
            {!sidebarCollapsed && <ChevronDown className="w-4 h-4 text-purple-300 shrink-0" />}
          </button>

          {/* Architecturally Separated Switcher Popover Menu */}
          {switcherOpen && (
            <div className="absolute left-3 right-3 top-full mt-1.5 bg-[#22173B] border border-purple-700/60 rounded-xl shadow-2xl z-50 p-2.5 text-xs min-w-[270px]">
              {/* Section 1: Accounting Firm Practice Portal */}
              <div className="px-2 py-1 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  Accounting Practice Portal
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-500/30">
                  Firm Hub
                </span>
              </div>
              <Link
                href="/accounting-practice"
                onClick={() => { setSwitcherOpen(false); setMobileMenuOpen(false); }}
                className="w-full flex items-center justify-between px-2.5 py-2.5 rounded-lg text-left transition-colors cursor-pointer mt-1 border bg-emerald-950/50 text-emerald-100 border-emerald-700/40 hover:bg-emerald-900/60"
              >
                <div className="min-w-0 pr-2">
                  <div className="font-semibold truncate">Open firm workspace</div>
                  <div className="text-[10px] opacity-85 truncate">
                    Live client invitations and access
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              </Link>

              <div className="my-2.5 border-t border-white/10" />

              {/* Section 2: Isolated Business Organizations */}
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-purple-300/75">
                Business Organizations (Isolated Ledgers)
              </div>
              <div className="space-y-1 mt-1">
                {Object.values(tenants).map((t) => {
                  const isSelected = activeWorkspaceId === t.id && !accountantSession;
                  return (
                    <button
                      key={t.id}
                      onClick={() => handleSelectWorkspace(t.id, null)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-purple-600 text-white' : 'text-purple-100 hover:bg-white/10'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-medium truncate">{t.name}</div>
                        <div className="text-[10px] opacity-75 truncate">{t.typeLabel}</div>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="my-2 border-t border-white/10" />
              <button
                onClick={() => {
                  setSwitcherOpen(false);
                  setAuthScreenMode('portal');
                }}
                className="w-full px-2.5 py-2 rounded-lg text-purple-200 hover:text-white hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Open Full Workspace Gate</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Dynamic Module Navigation List */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {Object.entries(sidebarGroups).map(([sectionName, items]) => (
            <div key={sectionName}>
              {!sidebarCollapsed && (
                <div className="px-2.5 mb-2 text-[10px] font-semibold uppercase tracking-wider text-purple-300/60">
                  {sectionName}
                </div>
              )}
              <div className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveNav(item.id);
                        setMobileMenuOpen(false);
                      }}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'text-purple-200/80 hover:text-white hover:bg-white/[0.07]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-purple-300/80'}`} />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Active Role & Permission Footer Badge */}
        <div className="p-3 border-t border-white/10 bg-black/20">
          {!sidebarCollapsed ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-purple-300/70 font-semibold">
                  Active Role
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
              </div>
              <div className="text-xs font-medium text-white truncate">
                {accountantSession
                  ? `${accountantSession.accountantName} (External)`
                  : isPracticeWorkspace
                  ? practiceData.role
                  : currentTenant.defaultRole}
              </div>
              <button
                onClick={() => setAuthScreenMode('login')}
                className="w-full mt-1 py-1.5 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-purple-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                Switch Account / Login View
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthScreenMode('login')}
              title="Login / Account Preview"
              className="w-full flex justify-center py-2 text-purple-300 hover:text-white cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* ==================================================================== */}
      {/* MAIN WORKSPACE CANVAS                                                */}
      {/* ==================================================================== */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* ACCOUNTANT GUEST BANNER (Shown ONLY when an accountant enters a client workspace) */}
        {accountantSession && !isPracticeWorkspace && (
          <div className="bg-emerald-950 text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs border-b border-emerald-700">
            <div className="flex items-center gap-2.5">
              <span className="px-2 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/40 font-semibold text-emerald-200">
                PRACTICE SESSION
              </span>
              <span>
                Viewing <strong>{currentTenant.name}</strong> as External Accountant (
                <strong className="text-emerald-200">{accountantSession.permissionLevel}</strong>)
              </span>
            </div>
            <button
              onClick={() => handleSelectWorkspace('sterling-vance-practice', null)}
              className="px-3 py-1 rounded-md bg-white text-emerald-950 font-semibold hover:bg-emerald-50 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Return to {accountantSession.firmName} Practice
            </button>
          </div>
        )}

        {/* TOP HEADER BAR */}
        <header className="h-16 bg-white border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Search Bar Trigger */}
            <button
              onClick={() => setSearchModalOpen(true)}
              className="flex items-center justify-between gap-6 px-3.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-slate-100/80 text-slate-500 text-xs w-48 sm:w-72 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  {isPracticeWorkspace ? 'Search client entities, staff...' : `Search ${currentTenant.name}...`}
                </span>
              </span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 bg-white border border-slate-200 rounded">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Date Range Selector */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-purple-600" />
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="bg-transparent focus:outline-none cursor-pointer"
              >
                <option>Dec 1 – Dec 31, 2026</option>
                <option>Q4 2026 (Oct – Dec)</option>
                <option>FY 2026 Year-to-Date</option>
              </select>
            </div>

            {/* Context-Sensitive Quick Action Button */}
            {!isPracticeWorkspace ? (
              <button
                onClick={() => {
                  if (!canAccountantCreateEntries) {
                    triggerToast('Read-Only Audit scope: Posting new transactions is disabled by client owner.');
                    return;
                  }
                  setQuickModalOpen(true);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer ${
                  canAccountantCreateEntries
                    ? 'bg-purple-700 hover:bg-purple-800 text-white'
                    : 'bg-slate-100 text-slate-500 border border-slate-200'
                }`}
              >
                {canAccountantCreateEntries ? <Plus className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">
                  {!canAccountantCreateEntries
                    ? 'Read-Only Scope'
                    : currentTenant.type === 'real_estate'
                    ? 'New Rent / Bill'
                    : currentTenant.type === 'construction'
                    ? 'New IPC / Bill'
                    : 'New Invoice / Bill'}
                </span>
              </button>
            ) : (
              <button
                onClick={() => setActiveNav('practice_clients')}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Building className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Manage Client Portfolio</span>
              </button>
            )}

            {/* Notifications Bell */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                <span className="w-2 h-2 rounded-full bg-purple-600 absolute top-1.5 right-1.5" />
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-xl z-50 p-3 text-xs">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                    <span className="font-semibold text-slate-900">Workspace Alerts</span>
                    <span className="text-[11px] text-purple-700 font-medium">Isolated Feed</span>
                  </div>
                  <div className="space-y-2.5">
                    {isPracticeWorkspace ? (
                      <>
                        <div className="p-2 rounded-lg bg-purple-50/70 border border-purple-100">
                          <p className="font-medium text-slate-900">New Client Practice Invitation</p>
                          <p className="text-slate-600 mt-0.5">Horizon Cold-Chain Logistics invited Sterling & Vance LLP.</p>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-50">
                          <p className="font-medium text-slate-900">6 Draft Journals Ready</p>
                          <p className="text-slate-600 mt-0.5">Apex Civil & Structural Corp awaiting partner review.</p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-100">
                          <p className="font-medium text-slate-900">Bank Feed Synced</p>
                          <p className="text-slate-600 mt-0.5">
                            New statement lines imported for {currentTenant.name}.
                          </p>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-50">
                          <p className="font-medium text-slate-900">External Accountant Active</p>
                          <p className="text-slate-600 mt-0.5">
                            {currentTenant.accountantAccess.firmName} has {currentTenant.accountantAccess.grantedPermissions.length} active permissions.
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Avatar */}
            <button
              onClick={() => setAuthScreenMode('portal')}
              title="Open Workspace Directory"
              className="w-8 h-8 rounded-full bg-purple-100 border border-purple-200 text-purple-800 font-semibold text-xs flex items-center justify-center cursor-pointer"
            >
              CV
            </button>
          </div>
        </header>

        {/* ================================================================== */}
        {/* DYNAMIC WORKSPACE VIEWPORT                                         */}
        {/* ================================================================== */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {/* ============================================================== */}
          {/* A. DEDICATED ACCOUNTING FIRM PRACTICE WORKSPACE                */}
          {/* ============================================================== */}
          <AccountingPracticeWorkspaceView
            isPracticeWorkspace={isPracticeWorkspace}
            practiceData={practiceData}
            dateRange={dateRange}
            activeNav={activeNav}
            setActiveNav={setActiveNav}
            clientDirectorySearch={clientDirectorySearch}
            setClientDirectorySearch={setClientDirectorySearch}
            clientTypeFilter={clientTypeFilter}
            setClientTypeFilter={setClientTypeFilter}
            handleSelectWorkspace={handleSelectWorkspace}
            handleAcceptInvite={handleAcceptInvite}
            handleDeclineInvite={handleDeclineInvite}
            handleAssignClientStaff={handleAssignClientStaff}
          />

          {/* ============================================================== */}
          {/* B. COMPANY WORKSPACE DASHBOARDS (REAL ESTATE / CONST / TRADE)  */}
          {/* ============================================================== */}
          <CompanyDashboardOverview
            isPracticeWorkspace={isPracticeWorkspace}
            activeNav={activeNav}
            currentTenant={currentTenant}
            accountantSession={accountantSession}
            setActiveNav={setActiveNav}
            dateRange={dateRange}
          />

          {/* ============================================================== */}
          {/* C. REAL-ESTATE SPECIFIC SUB-SCREENS (PROPERTIES & UNITS)       */}
          {/* ============================================================== */}
          <RealEstateOperationsView isPracticeWorkspace={isPracticeWorkspace} currentTenant={currentTenant} activeNav={activeNav} setQuickModalOpen={setQuickModalOpen} selectedPropertyFilter={selectedPropertyFilter} setSelectedPropertyFilter={setSelectedPropertyFilter} />

          {/* ============================================================== */}
          {/* D. CONSTRUCTION & CIVIL ENGINEERING SUB-SCREENS                */}
          {/* ============================================================== */}
          <ConstructionOperationsView isPracticeWorkspace={isPracticeWorkspace} currentTenant={currentTenant} activeNav={activeNav} setQuickModalOpen={setQuickModalOpen} />

          {/* ============================================================== */}
          {/* E. GENERAL TRADING INVENTORY CATALOG                           */}
          {/* ============================================================== */}
          <InventoryOperationsView isPracticeWorkspace={isPracticeWorkspace} currentTenant={currentTenant} activeNav={activeNav} />

          {/* ============================================================== */}
          {/* F. SALES INVOICES & PURCHASE BILLS (ALL COMPANY TENANTS)       */}
          {/* ============================================================== */}
          <CompanyOperationsViews
            isPracticeWorkspace={isPracticeWorkspace}
            activeNav={activeNav}
            currentTenant={currentTenant}
            setQuickModalOpen={setQuickModalOpen}
            ledgerFilter={ledgerFilter}
            setLedgerFilter={setLedgerFilter}
            ledgerSearch={ledgerSearch}
            setLedgerSearch={setLedgerSearch}
            filteredLedger={filteredLedger}
            handleToggleReconcile={handleToggleReconcile}
            reportTab={reportTab}
            setReportTab={setReportTab}
            triggerToast={triggerToast}
            handleToggleAccountantPerm={handleToggleAccountantPerm}
            MODULE_DEFINITIONS={MODULE_DEFINITIONS}
          />
        </main>
      </div>

      {/* ==================================================================== */}
      {/* QUICK ACTION CREATE INVOICE / BILL MODAL                             */}
      {/* ==================================================================== */}
      {quickModalOpen && !isPracticeWorkspace && (
        <div className="fixed inset-0 bg-slate-950/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Post Entry to {currentTenant.name}
                </h3>
                <p className="text-xs text-slate-500">Isolated tenant general ledger entry</p>
              </div>
              <button
                onClick={() => setQuickModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDocument} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Entry Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {['Invoice', 'Bill'].map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => setNewDocType(t)}
                      className={`py-2 rounded-lg font-medium border cursor-pointer ${
                        newDocType === t
                          ? 'bg-purple-700 text-white border-purple-700'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {t === 'Invoice' ? 'Sales / Rent / IPC Invoice' : 'Supplier / Vendor Bill'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {newDocType === 'Invoice' ? 'Client / Tenant Name' : 'Vendor / Subcontractor Name'}
                </label>
                <input
                  type="text"
                  required
                  value={newDocParty}
                  onChange={(e) => setNewDocParty(e.target.value)}
                  placeholder={
                    currentTenant.type === 'real_estate'
                      ? 'e.g., Unit MR-204 • Tola Martins'
                      : currentTenant.type === 'construction'
                      ? 'e.g., Coastal Lot 2 • IPC #09'
                      : 'e.g., Prime Retail Distributors'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (USD)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={newDocAmount}
                    onChange={(e) => setNewDocAmount(e.target.value)}
                    placeholder="4500.00"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={newDocDueDate}
                    onChange={(e) => setNewDocDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-medium cursor-pointer"
                >
                  Post to Ledger
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* GLOBAL COMMAND SEARCH MODAL (⌘K)                                     */}
      {/* ==================================================================== */}
      {searchModalOpen && (
        <div className="fixed inset-0 bg-slate-950/50 z-50 flex items-start justify-center pt-20 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-100 flex items-center gap-2.5">
              <Search className="w-4 h-4 text-purple-600" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to workspace, module, or switch company..."
                className="flex-1 text-sm focus:outline-none"
              />
              <button
                onClick={() => setSearchModalOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-700 px-2 py-1 rounded border border-slate-200 cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="p-3 max-h-80 overflow-y-auto space-y-3 text-xs">
              <div>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Switch Isolated Organization
                </div>
                {Object.values(tenants)
                  .filter((t) => t.name.toLowerCase().includes(searchQuery.toLowerCase()))
                  .map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        handleSelectWorkspace(t.id, null);
                        setSearchModalOpen(false);
                        setSearchQuery('');
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-purple-50 flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="font-medium text-slate-900">{t.name}</span>
                      <span className="text-slate-500">{t.typeLabel}</span>
                    </button>
                  ))}
                <button
                  onClick={() => {
                    handleSelectWorkspace('sterling-vance-practice', null);
                    setSearchModalOpen(false);
                    setSearchQuery('');
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-emerald-50 flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="font-medium text-emerald-900">Sterling & Vance LLP</span>
                  <span className="text-emerald-700 font-medium">Accounting Firm Practice</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Action Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#19112B] text-white px-4 py-2.5 rounded-xl shadow-lg border border-purple-700/60 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}