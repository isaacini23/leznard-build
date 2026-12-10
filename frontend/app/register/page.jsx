'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiRequest } from '../../lib/api';

const BUSINESS_TYPES = [
  { value: 'real_estate', label: 'Real estate' },
  { value: 'construction', label: 'Construction & civil engineering' },
  { value: 'general_business', label: 'General business' },
  { value: 'logistics', label: 'Logistics' },
  { value: 'accounting_firm', label: 'Accounting firm' },
  { value: 'other', label: 'Other' }
];

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [businessType, setBusinessType] = useState('general_business');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await apiRequest('/register/', {
        method: 'POST',
        body: {
          full_name: fullName.trim(),
          company_name: companyName.trim(),
          business_type: businessType,
          email: email.trim(),
          password
        }
      });
      // RegisterView creates the account, creates its first company,
      // and establishes the Django session. The home page restores that session.
      router.replace('/');
    } catch (requestError) {
      setError(requestError.message || 'We could not create your account. Please try again.');
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F8FA] flex flex-col lg:flex-row font-sans text-slate-900">
      <section className="lg:w-5/12 bg-[#19112B] text-white p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-purple-600 flex items-center justify-center font-bold text-lg">L</span>
            <span className="text-xl font-bold tracking-wider">LEZNARD</span>
          </Link>
          <div className="mt-14">
            <span className="inline-flex px-3 py-1 rounded-full text-xs font-medium bg-purple-950 text-purple-200 border border-purple-700/50">
              Business workspace registration
            </span>
            <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight mt-5 leading-tight">
              One workspace for your business operations and accounting.
            </h1>
            <p className="text-purple-200/80 text-sm mt-4 leading-relaxed max-w-md">
              Create your Leznard account and establish your first company workspace. You can invite your team and grant an accounting firm access later.
            </p>
          </div>
        </div>
        <p className="text-xs text-purple-300/70 mt-12">Your company records remain isolated from other organizations.</p>
      </section>

      <section className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-slate-900">Create your account</h2>
            <p className="text-sm text-slate-500 mt-1">Set up your user account and first business workspace.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="full-name" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">Full name</label>
              <input id="full-name" name="full_name" type="text" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={200} required className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600" />
            </div>

            <div>
              <label htmlFor="company-name" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">Business / company name</label>
              <input id="company-name" name="company_name" type="text" autoComplete="organization" value={companyName} onChange={(event) => setCompanyName(event.target.value)} maxLength={200} required className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600" />
            </div>

            <div>
              <label htmlFor="business-type" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">Primary business type</label>
              <select id="business-type" name="business_type" value={businessType} onChange={(event) => setBusinessType(event.target.value)} required className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-600">
                {BUSINESS_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>{type.label}</option>
                ))}
              </select>
              <p className="text-xs text-slate-500 mt-1.5">This sets your company's registered business type. You can change it during the first four days after registration.</p>
            </div>

            <div>
              <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">Work email</label>
              <input id="email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600" />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">Password</label>
              <input id="password" name="password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600" />
            </div>

            <div>
              <label htmlFor="confirm-password" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">Confirm password</label>
              <input id="confirm-password" name="confirm_password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} required className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600" />
            </div>

            {error && <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}

            <button type="submit" disabled={busy} className="w-full py-2.5 px-4 bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2">
              {busy ? 'Creating your workspace…' : 'Create account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link href="/" className="font-semibold text-purple-700 hover:text-purple-900 hover:underline">Sign in</Link>
          </p>
          <p className="mt-5 pt-5 border-t border-slate-100 text-xs text-slate-400 text-center">
            By creating an account, you create a new company workspace with Administrator access.
          </p>
        </div>
      </section>
    </main>
  );
}
