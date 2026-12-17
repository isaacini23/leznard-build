'use client';

import Link from 'next/link';
import { apiRequest } from '../../lib/api';
import { ChevronRight } from 'lucide-react';

export default function LoginScreen({
  loginEmail, setLoginEmail, loginPassword, setLoginPassword,
  loginError, loginBusy, setLoginBusy, setLoginError,
  setCurrentUser, setOrganizations, setAuthScreenMode
}) {
  return (
      <div className="min-h-screen bg-[#F7F8FA] flex flex-col lg:flex-row font-sans text-slate-900">
        {/* Left Brand Architectural Panel */}
        <div className="lg:w-5/12 bg-[#19112B] text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-purple-600 flex items-center justify-center font-bold text-lg tracking-tight shadow-md">
                L
              </div>
              <span className="text-xl font-bold tracking-wider">LEZNARD</span>
            </div>
            <div className="mt-14">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-purple-950/90 text-purple-200 border border-purple-700/50">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Multi-Tenant Enterprise Cloud
              </span>
              <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight mt-5 leading-tight">
                Financial precision tailored to your industry.
              </h1>
              <p className="text-purple-200/80 text-sm mt-4 leading-relaxed max-w-md">
                Isolated workspaces for Real Estate portfolios, Civil & Building Construction, Commercial Trading, and Chartered Accounting Practices.
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-12 pt-8 border-t border-purple-900/60 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-purple-900/70 flex items-center justify-center shrink-0 mt-0.5">
                <Lock className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Strict Tenant Ledger Isolation</p>
                <p className="text-xs text-purple-300/75 mt-0.5">
                  Each entity maintains its own chart of accounts, permissions, and operational workflows.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-8 shadow-xs">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold text-slate-900">Sign in to Leznard</h2>
              <p className="text-sm text-slate-500 mt-1">
                Enter your credentials to access your authorized organizations.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLoginBusy(true);
                setLoginError('');
                try {
                  const result = await apiRequest('/login/', { method: 'POST', body: { email: loginEmail, password: loginPassword } });
                  setCurrentUser(result.user || null);
                  setOrganizations(result.organizations || []);
                  setAuthScreenMode('portal');
                } catch (error) {
                  setLoginError(error.message || 'Unable to sign in. Check your credentials and API connection.');
                } finally {
                  setLoginBusy(false);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Work Email
                </label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Password
                  </label>
                  <span className="text-xs text-slate-400">SSO / Passkey (planned)</span>
                </div>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                  required
                />
              </div>

              {loginError && <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{loginError}</p>}
              <button
                type="submit"
                disabled={loginBusy}
                className="w-full py-2.5 px-4 bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                {loginBusy ? 'Signing in…' : 'Continue to Workspace Selector'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-slate-600">
              <span>New to Leznard? <Link href="/register" className="font-semibold text-purple-700 hover:text-purple-900 hover:underline">Create your account</Link></span>
              <Link href="/tenant-portal" className="font-semibold text-purple-700 hover:text-purple-900 hover:underline">Tenant portal</Link>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Organization-level access controls</span>
              <span className="text-slate-400">Secure session sign-in</span>
            </div>
          </div>
        </div>
      </div>
    );
}
