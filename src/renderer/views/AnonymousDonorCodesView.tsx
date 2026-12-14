import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  HeartHandshake,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnonymousDonorCode,
  AnonymousDonorCodeInput,
  DonorStatus,
  DonorTier,
  DonorType,
  OrgSettings,
} from '../../shared/types';
import {
  computeDefaultAnonymousCode,
  formatCurrency,
  formatDateDisplay,
} from '../../shared/formatters';
import { api } from '../api';
import {
  ConfirmModal,
  getTableHeaderClass,
  inputCls,
  labelCls,
  SortIndicator,
} from '../components/ui';

const emptyForm: Required<Omit<AnonymousDonorCodeInput, 'donor_name'>> = {
  code: '',
  donor_type: 'Individual',
  donor_tier: 'Standard',
  status: 'Active',
  title: '',
  first_name: '',
  last_name: '',
  organization_name: '',
  email: '',
  phone: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'USA',
  tags: '',
  notes: '',
};

type AnonSortKey = 'name' | 'tier' | 'lifetime' | 'last_gift';

export const AnonymousDonorCodesView: React.FC<{
  org: OrgSettings;
  onBackToAdmin: () => void;
  onAfterMutate: () => Promise<void>;
  onOpenNewDonationForDonor?: (donorId: number) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({
  org,
  onBackToAdmin,
  onAfterMutate,
  onOpenNewDonationForDonor,
  onNotify,
}) => {
  const [entries, setEntries] = useState<AnonymousDonorCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<AnonSortKey>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [deleteTarget, setDeleteTarget] = useState<AnonymousDonorCode | null>(null);
  const formPanelRef = useRef<HTMLDivElement | null>(null);

  const sym = org.currency_symbol || '$';

  const loadEntries = useCallback(async () => {
    try {
      const rows = await api.listAnonymousDonorCodes();
      setEntries(rows);
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const suggestedCode = computeDefaultAnonymousCode(
    form.first_name,
    form.last_name,
    entries,
    editingId
  );

  useEffect(() => {
    if (!codeManuallyEdited && editingId === null) {
      setForm((prev) =>
        prev.code === suggestedCode ? prev : { ...prev, code: suggestedCode }
      );
    }
  }, [suggestedCode, codeManuallyEdited, editingId]);

  const resetForm = () => {
    setEditingId(null);
    setCodeManuallyEdited(false);
    setForm(emptyForm);
  };

  const startEdit = (entry: AnonymousDonorCode) => {
    setEditingId(entry.id);
    setCodeManuallyEdited(Boolean((entry.code || '').trim()));
    setForm({
      code: entry.code || '',
      donor_type: entry.donor_type || 'Individual',
      donor_tier: entry.donor_tier || 'Standard',
      status: entry.status || 'Active',
      title: entry.title || '',
      first_name: entry.first_name || '',
      last_name: entry.last_name || '',
      organization_name: entry.organization_name || '',
      email: entry.email || '',
      phone: entry.phone || '',
      address_line1: entry.address_line1 || '',
      address_line2: entry.address_line2 || '',
      city: entry.city || '',
      state: entry.state || '',
      postal_code: entry.postal_code || '',
      country: entry.country || 'USA',
      tags: entry.tags || '',
      notes: entry.notes || '',
    });
    formPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!form.code.trim()) {
      onNotify('error', 'Please enter an Anonymous Code.');
      return;
    }
    if (
      !form.first_name.trim() &&
      !form.last_name.trim() &&
      !form.organization_name.trim()
    ) {
      onNotify(
        'error',
        'Please enter at least a First Name, Last Name, or Organization Name.'
      );
      return;
    }

    setSaving(true);
    try {
      if (editingId !== null) {
        const updated = await api.updateAnonymousDonorCode(editingId, form);
        resetForm();
        await loadEntries();
        await onAfterMutate();
        onNotify('success', `Updated anonymous donor entry "${updated.code}"`);
      } else {
        const created = await api.createAnonymousDonorCode(form);
        resetForm();
        await loadEntries();
        await onAfterMutate();
        onNotify(
          'success',
          `Added anonymous donor code "${created.code}" and synced Donors Directory`
        );
      }
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleSort = (key: AnonSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'lifetime' || key === 'last_gift' ? 'desc' : 'asc');
    }
  };

  const filtered = entries.filter((ac) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const hay = [
      ac.code,
      ac.display_name || ac.donor_name,
      ac.first_name,
      ac.last_name,
      ac.organization_name,
      ac.email,
      ac.phone,
      ac.city,
      ac.state,
      ac.tags,
      ac.donor_tier,
      ac.donor_type,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });

  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0;
    if (sortKey === 'name') {
      cmp =
        (a.display_name || a.donor_name || '').localeCompare(
          b.display_name || b.donor_name || ''
        ) || a.code.localeCompare(b.code);
    } else if (sortKey === 'tier') {
      cmp =
        (a.donor_tier || '').localeCompare(b.donor_tier || '') ||
        (a.donor_type || '').localeCompare(b.donor_type || '');
    } else if (sortKey === 'lifetime') {
      cmp = (a.total_donated || 0) - (b.total_donated || 0);
    } else if (sortKey === 'last_gift') {
      cmp = (a.last_donation_date || '').localeCompare(b.last_donation_date || '');
    }
    return sortDir === 'asc' ? cmp : -cmp;
  });

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-5 h-5 text-amber-600" />
              Confidential Anonymous Donor Code Directory
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-100 text-rose-800 border border-rose-200">
              Admin Only
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Maintain confidential identities and contact records mapped to anonymous ledger codes. Only the <strong>Anonymous Code</strong> appears in the public Donors Directory.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToAdmin}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Administrator Console
        </button>
      </div>

      {/* Top Add / Edit Panel */}
      <div
        ref={formPanelRef}
        className={`bg-white rounded-xl border p-5 sm:p-6 shadow-xs space-y-4 transition ${
          editingId !== null
            ? 'border-amber-400 ring-2 ring-amber-400/20'
            : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            {editingId !== null ? (
              <>
                <Pencil className="w-4 h-4 text-amber-600" />
                Editing Anonymous Donor Entry ({form.code || 'Code'})
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 text-emerald-600" />
                Add Anonymous Donor Entry
              </>
            )}
          </h2>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
          {/* Row 1: Title, First Name, Last Name, Organization Name */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="anon-title" className={labelCls}>
                Title
              </label>
              <input
                id="anon-title"
                type="text"
                className={inputCls}
                placeholder="Mr./Dr."
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="anon-first-name" className={labelCls}>
                First Name
              </label>
              <input
                id="anon-first-name"
                type="text"
                className={inputCls}
                placeholder="First name(s)"
                value={form.first_name}
                onChange={(e) => {
                  const nextFirst = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    first_name: nextFirst,
                    code: codeManuallyEdited
                      ? prev.code
                      : computeDefaultAnonymousCode(
                          nextFirst,
                          prev.last_name,
                          entries,
                          editingId
                        ),
                  }));
                }}
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="anon-last-name" className={labelCls}>
                Last Name
              </label>
              <input
                id="anon-last-name"
                type="text"
                className={inputCls}
                placeholder="Last name"
                value={form.last_name}
                onChange={(e) => {
                  const nextLast = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    last_name: nextLast,
                    code: codeManuallyEdited
                      ? prev.code
                      : computeDefaultAnonymousCode(
                          prev.first_name,
                          nextLast,
                          entries,
                          editingId
                        ),
                  }));
                }}
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="anon-org-name" className={labelCls}>
                Organization Name
              </label>
              <input
                id="anon-org-name"
                type="text"
                className={inputCls}
                placeholder="For corporate or foundation donors"
                value={form.organization_name}
                onChange={(e) =>
                  setForm({ ...form, organization_name: e.target.value })
                }
              />
            </div>
          </div>

          {/* Row 2: Anonymous Code *, Donor Type, Stewardship Tier, Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="anon-code-input" className="block text-xs font-semibold text-slate-700">
                  Anonymous Code *
                </label>
                {suggestedCode &&
                  form.code.trim().toUpperCase() !== suggestedCode.toUpperCase() && (
                    <button
                      type="button"
                      onClick={() => {
                        setCodeManuallyEdited(false);
                        setForm((prev) => ({ ...prev, code: suggestedCode }));
                      }}
                      className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                      title={`Set code to default ${suggestedCode}`}
                    >
                      Use {suggestedCode}
                    </button>
                  )}
              </div>
              <input
                id="anon-code-input"
                type="text"
                required
                maxLength={40}
                className={`${inputCls} font-mono font-semibold`}
                placeholder="e.g., ANON-JD01"
                value={form.code}
                onChange={(e) => {
                  const val = e.target.value;
                  setCodeManuallyEdited(true);
                  setForm((prev) => ({ ...prev, code: val }));
                }}
                onBlur={() => {
                  if (!form.code.trim() && suggestedCode) {
                    setCodeManuallyEdited(false);
                    setForm((prev) => ({ ...prev, code: suggestedCode }));
                  }
                }}
              />
            </div>
            <div>
              <label htmlFor="anon-donor-type" className={labelCls}>
                Donor Type
              </label>
              <select
                id="anon-donor-type"
                className={inputCls}
                value={form.donor_type}
                onChange={(e) =>
                  setForm({ ...form, donor_type: e.target.value as DonorType })
                }
              >
                <option value="Individual">Individual</option>
                <option value="Household">Household / Couple</option>
                <option value="Business">Business / Corporate</option>
                <option value="Foundation">Foundation</option>
                <option value="Organization">Organization</option>
                <option value="Civic/Religious">Civic / Religious Group</option>
              </select>
            </div>
            <div>
              <label htmlFor="anon-donor-tier" className={labelCls}>
                Stewardship Tier
              </label>
              <select
                id="anon-donor-tier"
                className={inputCls}
                value={form.donor_tier}
                onChange={(e) =>
                  setForm({ ...form, donor_tier: e.target.value as DonorTier })
                }
              >
                <option value="Standard">Standard</option>
                <option value="Recurring Sustainer">Recurring Sustainer</option>
                <option value="Major Donor">Major Donor</option>
                <option value="Board Member">Board Member</option>
                <option value="Volunteer">Volunteer</option>
                <option value="Legacy Society">Legacy Society</option>
              </select>
            </div>
            <div>
              <label htmlFor="anon-status" className={labelCls}>
                Status
              </label>
              <select
                id="anon-status"
                className={inputCls}
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as DonorStatus })
                }
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Deceased">Deceased</option>
              </select>
            </div>
          </div>

          {/* Row 3: Email Address & Primary Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="anon-email" className={labelCls}>
                Email Address
              </label>
              <input
                id="anon-email"
                type="email"
                className={inputCls}
                placeholder="donor@example.org"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="anon-phone" className={labelCls}>
                Primary Phone
              </label>
              <input
                id="anon-phone"
                type="text"
                className={inputCls}
                placeholder="(555) 555-0100"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>

          {/* Row 4: Mailing Address */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="anon-addr1" className={labelCls}>
                  Street Address Line 1
                </label>
                <input
                  id="anon-addr1"
                  type="text"
                  className={inputCls}
                  placeholder="123 Maple Ave"
                  value={form.address_line1}
                  onChange={(e) =>
                    setForm({ ...form, address_line1: e.target.value })
                  }
                />
              </div>
              <div>
                <label htmlFor="anon-addr2" className={labelCls}>
                  Apt / Suite / Line 2
                </label>
                <input
                  id="anon-addr2"
                  type="text"
                  className={inputCls}
                  placeholder="Apt 4B"
                  value={form.address_line2}
                  onChange={(e) =>
                    setForm({ ...form, address_line2: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="anon-city" className={labelCls}>
                  City
                </label>
                <input
                  id="anon-city"
                  type="text"
                  className={inputCls}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="anon-state" className={labelCls}>
                  State / Province
                </label>
                <input
                  id="anon-state"
                  type="text"
                  className={inputCls}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="anon-postal" className={labelCls}>
                  Zip / Postal Code
                </label>
                <input
                  id="anon-postal"
                  type="text"
                  className={inputCls}
                  value={form.postal_code}
                  onChange={(e) =>
                    setForm({ ...form, postal_code: e.target.value })
                  }
                />
              </div>
              <div>
                <label htmlFor="anon-country" className={labelCls}>
                  Country
                </label>
                <input
                  id="anon-country"
                  type="text"
                  className={inputCls}
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Row 5: Tags & Stewardship Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label htmlFor="anon-tags" className={labelCls}>
                Tags
              </label>
              <input
                id="anon-tags"
                type="text"
                className={inputCls}
                placeholder="e.g., Board Delivery, Year-End"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
              />
            </div>
            <div className="sm:col-span-8">
              <label htmlFor="anon-notes" className={labelCls}>
                Stewardship Notes
              </label>
              <textarea
                id="anon-notes"
                rows={2}
                className={inputCls}
                placeholder="Confidential delivery preferences or stewardship context..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {editingId !== null ? 'Cancel Edit' : 'Clear Form'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 shadow-xs"
            >
              {editingId !== null ? (
                <>
                  <Save className="w-4 h-4" />
                  {saving ? 'Updating...' : 'Update Anonymous Donor'}
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Add Anonymous Donor'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Directory List Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[14rem] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              className={`${inputCls} pl-9`}
              placeholder="Search code, confidential name, email, city, or tags..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="text-xs text-slate-500 font-medium">
            Showing <strong className="text-slate-800">{sorted.length}</strong> of{' '}
            <strong className="text-slate-800">{entries.length}</strong> confidential anonymous donor
            {entries.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className={getTableHeaderClass(org.table_header_theme, true)}>
              <tr>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Name
                    <SortIndicator active={sortKey === 'name'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('tier')}
                    className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Tier / Type
                    <SortIndicator active={sortKey === 'tier'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('lifetime')}
                    className="inline-flex items-center justify-end hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Lifetime Giving
                    <SortIndicator active={sortKey === 'lifetime'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('last_gift')}
                    className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Last Gift
                    <SortIndicator active={sortKey === 'last_gift'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400 text-sm">
                    Loading confidential anonymous donor records...
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400 text-sm">
                    {entries.length === 0
                      ? 'No confidential anonymous donors added yet. Use the form above to map your first code.'
                      : 'No confidential anonymous donors match your search.'}
                  </td>
                </tr>
              ) : (
                sorted.map((ac) => {
                  const isEditingThis = editingId === ac.id;
                  const locationStr = [ac.city, ac.state].filter(Boolean).join(', ');
                  const subDetails = [ac.email, ac.phone, locationStr]
                    .filter(Boolean)
                    .join(' • ');
                  return (
                    <tr
                      key={ac.id}
                      className={`transition ${
                        isEditingThis ? 'bg-amber-50/70' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(ac)}
                            className="font-semibold text-slate-900 hover:text-emerald-700 text-left"
                          >
                            {ac.display_name || ac.donor_name}
                          </button>
                          <span className="inline-block px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-mono text-xs font-bold">
                            {ac.code}
                          </span>
                          {ac.status !== 'Active' && (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-200 text-slate-700">
                              {ac.status}
                            </span>
                          )}
                        </div>
                        {subDetails && (
                          <div className="text-xs text-slate-500 mt-0.5">{subDetails}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="inline-block font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {ac.donor_tier || 'Standard'}
                        </span>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {ac.donor_type || 'Individual'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-bold text-slate-900">
                          {formatCurrency(ac.total_donated || 0, sym)}
                        </span>
                        <div className="text-[11px] text-slate-400">
                          {ac.donation_count || 0} gift
                          {(ac.donation_count || 0) === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateDisplay(ac.last_donation_date)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {onOpenNewDonationForDonor && ac.donor_id && (
                            <button
                              type="button"
                              onClick={() => onOpenNewDonationForDonor(ac.donor_id!)}
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                              title={`Record Donation for ${ac.code}`}
                              aria-label={`Record Donation for ${ac.code}`}
                            >
                              <HeartHandshake className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEdit(ac)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                            title="Edit Confidential Donor Entry"
                            aria-label={`Edit ${ac.code}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ac)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete Confidential Donor Entry"
                            aria-label={`Delete ${ac.code}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Remove Confidential Anonymous Donor Entry"
        message={
          deleteTarget
            ? `Remove confidential anonymous donor entry "${deleteTarget.code}" (${deleteTarget.display_name || deleteTarget.donor_name})? Existing coded donation records in the ledger and Donors Directory will NOT be deleted.`
            : ''
        }
        confirmLabel={saving ? 'Removing...' : 'Remove Entry'}
        danger
        onCancel={() => {
          if (!saving) setDeleteTarget(null);
        }}
        onConfirm={async () => {
          if (!deleteTarget || saving) return;
          setSaving(true);
          try {
            const removedCode = deleteTarget.code;
            if (editingId === deleteTarget.id) {
              resetForm();
            }
            await api.deleteAnonymousDonorCode(deleteTarget.id);
            setDeleteTarget(null);
            await loadEntries();
            onNotify('info', `Removed confidential entry "${removedCode}"`);
          } catch (err) {
            onNotify('error', (err as Error).message);
          } finally {
            setSaving(false);
          }
        }}
      />
    </div>
  );
};
