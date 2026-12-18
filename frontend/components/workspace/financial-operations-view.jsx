'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, Send, Save, FileUp } from 'lucide-react';
import { apiRequest } from '../../lib/api';

const input = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800';
const primary = 'rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50';
const today = () => new Date().toISOString().slice(0, 10);
const rows = (value) => Array.isArray(value) ? value : value?.results || value?.items || [];

function Field({ label, children }) {
  return <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>{children}</label>;
}
function money(value, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'NGN', maximumFractionDigits: 2 }).format(Number(value || 0));
}

export default function FinancialOperationsView({ organizationId, moduleId, title, permissions = [] }) {
  const can = (code) => permissions.includes('*') || permissions.includes(code);
  const [tab, setTab] = useState(moduleId === 'banking' ? 'bank' : 'documents');
  const [data, setData] = useState({ currency: 'NGN', contacts: [], accounts: [], banks: [], invoices: [], bills: [], payments: [], transactions: [], journals: [], reconciliations: [] });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [kind, setKind] = useState('sales');
  const [editingId, setEditingId] = useState('');
  const [doc, setDoc] = useState({ number: '', party: '', date: today(), due: today(), currency: 'NGN', rate: '1', description: '', quantity: '1', price: '0', discount: '0', tax: '0', ledger: '', notes: '' });
  const [payment, setPayment] = useState({ type: 'customer_receipt', date: today(), contact: '', account: '', amount: '', currency: 'NGN', rate: '1', method: 'bank_transfer', reference: '', allocations: [{ document: '', amount: '' }] });
  const [bank, setBank] = useState({ account: '', filename: 'statement.csv', csv: '' });
  const [preview, setPreview] = useState(null);
  const [match, setMatch] = useState({ transaction: '', line: '' });
  const [recon, setRecon] = useState({ account: '', start: today(), end: today(), balance: '' });

  const load = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true); setError('');
    const endpoints = [
      ['org', '/organizations/current/'], ['contacts', '/contacts/?is_active=true&page_size=100'],
      ['accounts', '/accounts/?active=true'], ['banks', '/bank-accounts/?page_size=100'],
      ['invoices', '/sales-invoices/?page_size=100'], ['bills', '/purchase-bills/?page_size=100'],
      ['payments', '/payments/?page_size=100'], ['transactions', '/bank-transactions/?page_size=100'],
      ['journals', '/journals/?status=posted&page_size=100'], ['reconciliations', '/bank-reconciliations/?page_size=100']
    ];
    try {
      const pairs = await Promise.all(endpoints.map(async ([key, path]) => {
        try { return [key, await apiRequest(path, { organizationId })]; }
        catch (err) { if (err.status === 403 || err.status === 404) return [key, null]; throw err; }
      }));
      const result = Object.fromEntries(pairs);
      const currency = result.org?.base_currency || 'NGN';
      setData({ currency, contacts: rows(result.contacts), accounts: rows(result.accounts), banks: rows(result.banks), invoices: rows(result.invoices), bills: rows(result.bills), payments: rows(result.payments), transactions: rows(result.transactions), journals: rows(result.journals), reconciliations: rows(result.reconciliations) });
      setDoc((old) => ({ ...old, currency }));
      setPayment((old) => ({ ...old, currency }));
    } catch (err) { setError(err.message || 'Unable to load financial data.'); }
    finally { setLoading(false); }
  }, [organizationId]);
  useEffect(() => { load(); }, [load]);

  const customers = useMemo(() => data.contacts.filter((c) => c.roles?.some((r) => r.role === 'customer' || r.role === 'tenant')), [data.contacts]);
  const suppliers = useMemo(() => data.contacts.filter((c) => c.roles?.some((r) => r.role === 'supplier')), [data.contacts]);
  const partyOptions = kind === 'sales' ? customers : suppliers;
  const paymentParties = payment.type === 'customer_receipt' ? customers : suppliers;
  const income = data.accounts.filter((a) => a.category === 'income' && a.is_active);
  const expenses = data.accounts.filter((a) => a.category === 'expense' && a.is_active);
  const cash = data.accounts.filter((a) => a.category === 'asset' && (a.account_type === 'cash' || a.account_type === 'bank') && a.is_active);
  const paymentDocs = payment.type === 'customer_receipt' ? data.invoices : data.bills;
  const openDocs = paymentDocs.filter((d) => d.status === 'posted' && Number(d.amount_due ?? d.total) > 0 && (payment.type === 'customer_receipt' ? d.customer === payment.contact : d.supplier === payment.contact) && (d.currency || data.currency) === payment.currency);
  const lines = data.journals.flatMap((j) => (j.lines || []).map((line) => ({ ...line, date: j.entry_date, ref: j.reference || j.id })));

  const notifyError = (err) => setError(err.message || 'The operation could not be completed.');
  const editDocument = (item, type) => {
    const line = (item.lines || [])[0] || {};
    setKind(type);
    setEditingId(item.id);
    setDoc({ number: item.number || '', party: type === 'sales' ? item.customer : item.supplier, date: item.document_date, due: item.due_date, currency: item.currency || data.currency, rate: String(item.exchange_rate || 1), description: line.description || '', quantity: String(line.quantity || 1), price: String(line.unit_price || 0), discount: String(line.discount_amount || 0), tax: String(line.tax_amount || 0), ledger: type === 'sales' ? line.revenue_account : line.expense_account, notes: item.notes || '' });
    setTab('documents');
    setMessage('Editing draft ' + item.number + '.');
    setError('');
  };
  const saveDocument = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const payload = {
      number: doc.number, document_date: doc.date, due_date: doc.due, currency: doc.currency, exchange_rate: doc.rate, notes: doc.notes,
      ...(kind === 'sales' ? { customer: doc.party } : { supplier: doc.party }),
      lines: [{
        description: doc.description, quantity: doc.quantity, unit_price: doc.price,
        discount_amount: doc.discount || '0', tax_amount: doc.tax || '0',
        ...(kind === 'sales' ? { revenue_account: doc.ledger } : { expense_account: doc.ledger })
      }]
    };
    try {
      const basePath = kind === 'sales' ? '/sales-invoices/' : '/purchase-bills/';
      await apiRequest(editingId ? basePath + editingId + '/' : basePath, { method: editingId ? 'PATCH' : 'POST', body: payload, organizationId });
      setMessage(editingId ? 'Draft updated.' : 'Draft saved. Review it in the register and post it when ready.');
      setEditingId('');
      setDoc({ number: '', party: '', date: today(), due: today(), currency: data.currency, rate: '1', description: '', quantity: '1', price: '0', discount: '0', tax: '0', ledger: '', notes: '' });
      await load();
    } catch (err) { notifyError(err); }
    finally { setBusy(false); }
  };
  const postDocument = async (item, type) => {
    setBusy(true); setError(''); setMessage('');
    try {
      await apiRequest((type === 'sales' ? '/sales-invoices/' : '/purchase-bills/') + item.id + '/post/', { method: 'POST', body: {}, organizationId });
      setMessage('Document posted to the accounting ledger.'); await load();
    } catch (err) { notifyError(err); } finally { setBusy(false); }
  };
  const savePayment = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const allocations = payment.allocations.filter((item) => item.document && item.amount).map((item) => payment.type === 'customer_receipt' ? { sales_invoice: item.document, amount: item.amount } : { purchase_bill: item.document, amount: item.amount });
    const payload = { payment_type: payment.type, payment_date: payment.date, contact: payment.contact, account: payment.account, amount: payment.amount, currency: payment.currency, exchange_rate: payment.rate, method: payment.method, reference: payment.reference, allocations };
    try {
      await apiRequest('/payments/', { method: 'POST', body: payload, organizationId });
      setMessage('Payment draft recorded. Post it to create the accounting entry.');
      setPayment({ type: 'customer_receipt', date: today(), contact: '', account: '', amount: '', currency: data.currency, rate: '1', method: 'bank_transfer', reference: '', allocations: [{ document: '', amount: '' }] });
      await load();
    } catch (err) { notifyError(err); } finally { setBusy(false); }
  };
  const postPayment = async (item) => {
    setBusy(true); setError(''); setMessage('');
    try { await apiRequest('/payments/' + item.id + '/post/', { method: 'POST', body: {}, organizationId }); setMessage('Payment posted to the ledger.'); await load(); }
    catch (err) { notifyError(err); } finally { setBusy(false); }
  };
  const previewCsv = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await apiRequest('/bank-transactions/import/', { method: 'POST', body: { bank_account_id: bank.account, csv_text: bank.csv, filename: bank.filename, preview: true }, organizationId });
      setPreview(result); setMessage((result.valid_rows || []).length + ' valid rows; ' + (result.errors || []).length + ' rejected rows.');
    } catch (err) { notifyError(err); } finally { setBusy(false); }
  };
  const importCsv = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await apiRequest('/bank-transactions/import/', { method: 'POST', body: { bank_account_id: bank.account, csv_text: bank.csv, filename: bank.filename }, organizationId });
      setMessage('Imported ' + result.imported_rows + ' rows; rejected ' + result.rejected_rows + '.'); setPreview(null); setBank((old) => ({ ...old, csv: '' })); await load();
    } catch (err) { notifyError(err); } finally { setBusy(false); }
  };
  const matchTransaction = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try { await apiRequest('/bank-transactions/' + match.transaction + '/match/', { method: 'POST', body: { journal_line_id: match.line }, organizationId }); setMessage('Statement transaction matched.'); setMatch({ transaction: '', line: '' }); await load(); }
    catch (err) { notifyError(err); } finally { setBusy(false); }
  };
  const createRecon = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try { await apiRequest('/bank-reconciliations/', { method: 'POST', body: { bank_account_id: recon.account, start_date: recon.start, end_date: recon.end, statement_closing_balance: recon.balance }, organizationId }); setMessage('Draft reconciliation created. Match all statement transactions before completing it.'); await load(); }
    catch (err) { notifyError(err); } finally { setBusy(false); }
  };
  const completeRecon = async (item) => {
    setBusy(true); setError(''); setMessage('');
    try { await apiRequest('/bank-reconciliations/' + item.id + '/complete/', { method: 'POST', body: {}, organizationId }); setMessage('Bank reconciliation completed.'); await load(); }
    catch (err) { notifyError(err); } finally { setBusy(false); }
  };

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading financial operations…</div>;
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-semibold text-slate-900">{title || 'Financial operations'}</h1><p className="mt-1 text-sm text-slate-500">Create invoices and bills, allocate receipts and payments, and reconcile bank statements.</p></div><button type="button" onClick={load} className={secondary}><RefreshCw size={14} /> Refresh</button></div>
    {error && <div role="alert" className="flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle size={16} />{error}</div>}
    {message && <div role="status" className="flex gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={16} />{message}</div>}
    <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">{[['documents','Invoices & bills'],['payments','Payments & allocations'],['bank','Bank reconciliation']].map(([id,label]) => <button key={id} type="button" onClick={() => setTab(id)} className={'rounded-lg px-3 py-2 text-xs font-semibold ' + (tab === id ? 'bg-violet-100 text-violet-800' : 'text-slate-600 hover:bg-slate-100')}>{label}</button>)}</div>

    {tab === 'documents' && <div className="grid gap-5 xl:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold">Create sales invoice or purchase bill</h2><select value={kind} onChange={(e) => { setKind(e.target.value); setDoc((old) => ({ ...old, party: '', ledger: '' })); }} className={input}><option value="sales">Sales invoice</option><option value="purchase">Purchase bill</option></select></div>
        <form onSubmit={saveDocument} className="space-y-3"><div className="grid gap-3 sm:grid-cols-2">
          <Field label="Document number"><input required value={doc.number} onChange={(e) => setDoc({ ...doc, number: e.target.value })} className={input} /></Field>
          <Field label={kind === 'sales' ? 'Customer' : 'Supplier'}><select required value={doc.party} onChange={(e) => setDoc({ ...doc, party: e.target.value })} className={input}><option value="">Select contact</option>{partyOptions.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}</select></Field>
          <Field label="Document date"><input required type="date" value={doc.date} onChange={(e) => setDoc({ ...doc, date: e.target.value })} className={input} /></Field>
          <Field label="Due date"><input required type="date" value={doc.due} onChange={(e) => setDoc({ ...doc, due: e.target.value })} className={input} /></Field>
          <Field label="Currency"><input required maxLength={3} value={doc.currency} onChange={(e) => setDoc({ ...doc, currency: e.target.value.toUpperCase() })} className={input} /></Field>
          <Field label="Exchange rate"><input required type="number" min="0.0000000001" step="any" value={doc.rate} onChange={(e) => setDoc({ ...doc, rate: e.target.value })} className={input} /></Field>
          <Field label="Line description"><input required value={doc.description} onChange={(e) => setDoc({ ...doc, description: e.target.value })} className={input} /></Field>
          <Field label={kind === 'sales' ? 'Revenue account' : 'Expense account'}><select required value={doc.ledger} onChange={(e) => setDoc({ ...doc, ledger: e.target.value })} className={input}><option value="">Select account</option>{(kind === 'sales' ? income : expenses).map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></Field>
          <Field label="Quantity"><input required type="number" min="0.0001" step="any" value={doc.quantity} onChange={(e) => setDoc({ ...doc, quantity: e.target.value })} className={input} /></Field>
          <Field label="Unit price"><input required type="number" min="0" step="any" value={doc.price} onChange={(e) => setDoc({ ...doc, price: e.target.value })} className={input} /></Field>
          <Field label="Discount"><input type="number" min="0" step="any" value={doc.discount} onChange={(e) => setDoc({ ...doc, discount: e.target.value })} className={input} /></Field>
          <Field label="Tax amount"><input type="number" min="0" step="any" value={doc.tax} onChange={(e) => setDoc({ ...doc, tax: e.target.value })} className={input} /></Field>
        </div><Field label="Notes"><textarea rows={2} value={doc.notes} onChange={(e) => setDoc({ ...doc, notes: e.target.value })} className={input} /></Field>
        <div className="flex flex-wrap gap-2"><button disabled={busy || !can(kind === 'sales' ? 'sales.invoice.manage' : 'purchases.bill.manage')} className={primary}><Save size={14} /> {editingId ? 'Update draft' : 'Save draft'}</button>{editingId && <button type="button" onClick={() => { setEditingId(''); setDoc({ number: '', party: '', date: today(), due: today(), currency: data.currency, rate: '1', description: '', quantity: '1', price: '0', discount: '0', tax: '0', ledger: '', notes: '' }); }} className={secondary}>Cancel edit</button>}</div><p className="text-[11px] text-slate-400">Drafts do not affect the ledger. Posting is a separate permission-controlled action.</p></form>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Document register</h2><div className="flex gap-1"><button type="button" onClick={() => setKind('sales')} className={secondary}>Sales</button><button type="button" onClick={() => setKind('purchase')} className={secondary}>Purchases</button></div></div>
        {(kind === 'sales' ? data.invoices : data.bills).length === 0 ? <p className="rounded-lg bg-slate-50 p-5 text-center text-xs text-slate-500">No documents found.</p> : <div className="space-y-2">{(kind === 'sales' ? data.invoices : data.bills).map((item) => <div key={item.id} className="rounded-lg border border-slate-100 p-3"><div className="flex justify-between gap-2"><div><p className="text-xs font-semibold text-slate-800">{item.number}</p><p className="text-[11px] text-slate-500">{item.document_date} · {item.customer_name || item.supplier_name || ''}</p></div><span className="text-[10px] font-semibold uppercase text-slate-500">{item.status}</span></div><div className="mt-2 flex items-center justify-between"><div><p className="text-xs font-semibold">{money(item.total, item.currency)}</p><p className="text-[10px] text-slate-500">Outstanding {money(item.amount_due, item.currency)}</p></div>{item.status === 'draft' && <div className="flex gap-1">{(item.lines || []).length <= 1 && <button type="button" onClick={() => editDocument(item, kind)} className={secondary}>Edit</button>}<button type="button" disabled={busy || !can(kind === 'sales' ? 'sales.invoice.post' : 'purchases.bill.post')} onClick={() => postDocument(item, kind)} className={primary}><Send size={12} /> Post</button></div>}</div></div>)}</div>}
      </section>
    </div>}

    {tab === 'payments' && <div className="grid gap-5 xl:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="mb-4 text-sm font-semibold">Record customer receipt or supplier payment</h2><form onSubmit={savePayment} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Payment type"><select value={payment.type} onChange={(e) => setPayment({ ...payment, type: e.target.value, contact: '', allocations: [{ document: '', amount: '' }] })} className={input}><option value="customer_receipt">Customer receipt</option><option value="supplier_payment">Supplier payment</option></select></Field>
        <Field label="Contact"><select required value={payment.contact} onChange={(e) => setPayment({ ...payment, contact: e.target.value, allocations: [{ document: '', amount: '' }] })} className={input}><option value="">Select contact</option>{paymentParties.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}</select></Field>
        <Field label="Payment date"><input required type="date" value={payment.date} onChange={(e) => setPayment({ ...payment, date: e.target.value })} className={input} /></Field>
        <Field label="Cash / bank ledger account"><select required value={payment.account} onChange={(e) => setPayment({ ...payment, account: e.target.value })} className={input}><option value="">Select account</option>{cash.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></Field>
        <Field label="Amount"><input required type="number" min="0.0001" step="any" value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} className={input} /></Field>
        <Field label="Currency"><input required maxLength={3} value={payment.currency} onChange={(e) => setPayment({ ...payment, currency: e.target.value.toUpperCase() })} className={input} /></Field>
        <Field label="Exchange rate"><input required type="number" min="0.0000000001" step="any" value={payment.rate} onChange={(e) => setPayment({ ...payment, rate: e.target.value })} className={input} /></Field>
        <Field label="Method"><select value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })} className={input}><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="card">Card</option><option value="cheque">Cheque</option><option value="direct_debit">Direct debit</option><option value="other">Other</option></select></Field>
        <Field label="Reference"><input value={payment.reference} onChange={(e) => setPayment({ ...payment, reference: e.target.value })} className={input} /></Field>
        <div className="sm:col-span-2 space-y-2"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-600">Allocate to posted documents</span><button type="button" onClick={() => setPayment({ ...payment, allocations: [...payment.allocations, { document: '', amount: '' }] })} className={secondary}>Add allocation</button></div>{payment.allocations.map((item, index) => <div key={index} className="grid gap-2 sm:grid-cols-[1fr_140px_auto]"><select value={item.document} onChange={(e) => setPayment({ ...payment, allocations: payment.allocations.map((row, i) => i === index ? { ...row, document: e.target.value } : row) })} className={input}><option value="">Leave this amount unallocated</option>{openDocs.map((d) => <option key={d.id} value={d.id}>{d.number} · outstanding {money(d.amount_due ?? d.total, d.currency)}</option>)}</select><input aria-label="Allocation amount" type="number" min="0.0001" step="any" value={item.amount} onChange={(e) => setPayment({ ...payment, allocations: payment.allocations.map((row, i) => i === index ? { ...row, amount: e.target.value } : row) })} className={input} placeholder="Amount" /><button type="button" onClick={() => setPayment({ ...payment, allocations: payment.allocations.filter((_, i) => i !== index) })} className={secondary}>Remove</button></div>)}</div></div>
        <button disabled={busy || !can('payments.payment.manage')} className={primary}><Save size={14} /> Save payment draft</button><p className="text-[11px] text-slate-400">A payment can be partially allocated. The backend validates contact, currency, exchange rate and allocation limits. Unallocated funds remain on the payment.</p>
      </form></section>
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="mb-3 text-sm font-semibold">Payment register</h2>{data.payments.length === 0 ? <p className="text-xs text-slate-500">No payments found.</p> : <div className="space-y-2">{data.payments.map((item) => <div key={item.id} className="rounded-lg border border-slate-100 p-3"><div className="flex justify-between gap-2"><div><p className="text-xs font-semibold">{item.reference || item.id.slice(0, 8)}</p><p className="text-[11px] text-slate-500">{item.payment_type} · {item.payment_date}</p></div><span className="text-[10px] uppercase text-slate-500">{item.status}</span></div><div className="mt-2 flex items-center justify-between"><div><p className="text-xs font-semibold">{money(item.amount, item.currency)}</p><p className="text-[10px] text-slate-500">Allocated {money(item.allocated_amount, item.currency)} · Unallocated {money(item.unallocated_amount, item.currency)}</p></div>{item.status === 'draft' && <button type="button" disabled={busy || !can('payments.payment.post')} onClick={() => postPayment(item)} className={primary}><Send size={12} /> Post</button>}</div></div>)}</div>}</section>
    </div>}

    {tab === 'bank' && <div className="grid gap-5 xl:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="mb-3 text-sm font-semibold">Import bank statement CSV</h2><div className="space-y-3"><Field label="Bank account"><select value={bank.account} onChange={(e) => setBank({ ...bank, account: e.target.value })} className={input}><option value="">Select bank account</option>{data.banks.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select></Field><Field label="Choose CSV file"><input type="file" accept=".csv,text/csv" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setBank({ ...bank, filename: file.name, csv: await file.text() }); }} className={input} /></Field><Field label="Filename"><input value={bank.filename} onChange={(e) => setBank({ ...bank, filename: e.target.value })} className={input} /></Field><Field label="CSV text"><textarea rows={7} value={bank.csv} onChange={(e) => setBank({ ...bank, csv: e.target.value })} className={input + ' font-mono text-xs'} placeholder={'date,description,amount,reference,id\n2026-12-01,Customer transfer,25000,TRX-01,bank-001\n2026-12-02,Office supplies,-7500,TRX-02,bank-002'} /></Field><p className="text-[11px] text-slate-500">Required columns: date (YYYY-MM-DD), amount. Optional: description, reference, id. Positive amounts are deposits; negative amounts are withdrawals.</p><div className="flex gap-2"><button type="button" disabled={busy || !can('banking.statement.import') || !bank.account || !bank.csv.trim()} onClick={previewCsv} className={secondary}>Preview</button><button type="button" disabled={busy || !can('banking.statement.import') || !preview?.valid_rows?.length} onClick={importCsv} className={primary}><FileUp size={14} /> Import valid rows</button></div>{preview && <p className="text-xs text-slate-600">{(preview.valid_rows || []).length} valid rows · {(preview.errors || []).length} rejected rows</p>}</div></section>
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="mb-3 text-sm font-semibold">Match imported transaction</h2><form onSubmit={matchTransaction} className="space-y-3"><Field label="Unmatched statement transaction"><select required value={match.transaction} onChange={(e) => setMatch({ ...match, transaction: e.target.value })} className={input}><option value="">Select transaction</option>{data.transactions.filter((t) => t.status === 'unmatched').map((t) => <option key={t.id} value={t.id}>{t.date} · {t.description} · {money(t.amount, data.currency)}</option>)}</select></Field><Field label="Posted ledger line"><select required value={match.line} onChange={(e) => setMatch({ ...match, line: e.target.value })} className={input}><option value="">Select journal line</option>{lines.map((line) => <option key={line.id} value={line.id}>{line.date} · {line.ref} · {line.account_code} · {money(Number(line.base_debit || 0) - Number(line.base_credit || 0), data.currency)}</option>)}</select></Field><button disabled={busy || !can('banking.reconciliation.manage')} className={primary}>Match transaction</button></form><div className="mt-4 max-h-48 space-y-2 overflow-y-auto border-t border-slate-100 pt-3">{data.transactions.map((t) => <div key={t.id} className="flex justify-between gap-2 rounded bg-slate-50 p-2 text-xs"><span>{t.date} · {t.description || t.reference}</span><span>{t.status}</span></div>)}</div></section>
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="mb-3 text-sm font-semibold">Create reconciliation</h2><form onSubmit={createRecon} className="grid gap-3 sm:grid-cols-2"><Field label="Bank account"><select required value={recon.account} onChange={(e) => setRecon({ ...recon, account: e.target.value })} className={input}><option value="">Select account</option>{data.banks.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field><Field label="Statement closing balance"><input required type="number" step="any" value={recon.balance} onChange={(e) => setRecon({ ...recon, balance: e.target.value })} className={input} /></Field><Field label="Start date"><input required type="date" value={recon.start} onChange={(e) => setRecon({ ...recon, start: e.target.value })} className={input} /></Field><Field label="End date"><input required type="date" value={recon.end} onChange={(e) => setRecon({ ...recon, end: e.target.value })} className={input} /></Field><button disabled={busy || !can('banking.reconciliation.manage')} className={primary}>Save draft</button></form><p className="mt-2 text-[11px] text-slate-500">Complete only after all statement transactions in the period are matched and the closing balance agrees with the ledger.</p></section>
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"><h2 className="mb-3 text-sm font-semibold">Reconciliation register</h2>{data.reconciliations.map((item) => <div key={item.id} className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-3"><div><p className="text-xs font-semibold">{item.bank_account_name}</p><p className="text-[11px] text-slate-500">{item.start_date} – {item.end_date} · {item.status} · {money(item.statement_closing_balance, data.currency)}</p></div>{item.status === 'draft' && <button type="button" disabled={busy || !can('banking.reconciliation.manage')} onClick={() => completeRecon(item)} className={primary}>Complete</button>}</div>)}</section>
    </div>}
    <p className="text-[11px] text-slate-400">All requests use the selected organization context. The backend remains authoritative for tenant isolation, permissions, validation and ledger posting.</p>
  </div>;
}
