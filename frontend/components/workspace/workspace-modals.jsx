'use client';

import { Search, X, Plus, FileText } from 'lucide-react';

export default function WorkspaceModals({
  quickModalOpen, isPracticeWorkspace, setQuickModalOpen,
  newDocType, setNewDocType, newDocParty, setNewDocParty,
  newDocAmount, setNewDocAmount, newDocDueDate, setNewDocDueDate,
  handleCreateDocument, searchModalOpen, setSearchModalOpen,
  searchQuery, setSearchQuery, tenants, handleSelectWorkspace
}) {
  return (
    <>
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


    </>
  );
}
