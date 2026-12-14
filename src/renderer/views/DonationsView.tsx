import React, { useState } from 'react';
import {
  HeartHandshake,
  Plus,
  Search,
  Download,
  Pencil,
  Trash2,
  FileCheck2,
  MailCheck,
  Printer,
  FileDown,
  X,
  ChevronUp,
  ChevronDown,
  CopyCheck,
} from 'lucide-react';
import type {
  Donation,
  DonationInput,
  DonationType,
  Donor,
  Fund,
  OrgSettings,
  PaymentMethod,
  ThankYouMethod,
  ThankYouStatus,
} from '../../shared/types';
import {
  formatCurrency,
  formatDateDisplay,
  isUnvaluedInKindDonation,
} from '../../shared/formatters';
import { ThankYouLetterSheet } from '../components/ThankYouLetterSheet';
import { ConfirmModal, getTableHeaderClass, inputCls, labelCls, Modal, SortIndicator, ThankYouBadge } from '../components/ui';

const todayIso = () => new Date().toISOString().slice(0, 10);

export const DonationFormModal: React.FC<{
  open: boolean;
  editingDonation: Donation | null;
  preselectedDonorId?: number | null;
  donors: Donor[];
  existingDonations?: Donation[];
  funds: Fund[];
  org: OrgSettings;
  onClose: () => void;
  onSave: (input: DonationInput, id?: number) => Promise<void>;
}> = ({
  open,
  editingDonation,
  preselectedDonorId,
  donors,
  existingDonations = [],
  funds,
  org,
  onClose,
  onSave,
}) => {
  const configuredDefaultFundId =
    org.default_donation_fund_id &&
    funds.some((f) => f.id === org.default_donation_fund_id)
      ? org.default_donation_fund_id
      : null;
  const defaultFundId = configuredDefaultFundId ?? funds[0]?.id ?? null;

  const formatDonorLabel = (d: Donor) =>
    `${d.display_name || `${d.first_name} ${d.last_name}`.trim()}${d.city ? ` (${d.city}, ${d.state})` : ''}`;

  const makeDefault = (donorId?: number | null): DonationInput => ({
    donor_id: donorId || 0,
    fund_id: defaultFundId,
    donation_date: todayIso(),
    amount: 100,
    tax_deductible_amount: 100,
    payment_method: 'Check',
    reference_number: '',
    donation_type: 'One-Time',
    campaign_name: '',
    is_anonymous: false,
    goods_services_provided: false,
    goods_services_description: '',
    goods_services_value: 0,
    in_kind_description: '',
    tribute_type: '',
    tribute_name: '',
    personal_delivery: false,
    thank_you_status: 'Pending',
    thank_you_sent_date: '',
    thank_you_method: '',
    thank_you_sent_by: org.signatory_name || '',
    receipt_number: '',
    notes: '',
  });

  const [form, setForm] = useState<DonationInput>(() => makeDefault(preselectedDonorId));
  const [amountText, setAmountText] = useState<string>(() =>
    String(makeDefault(preselectedDonorId).amount)
  );
  const [donorSearch, setDonorSearch] = useState('');
  const [donorDropdownOpen, setDonorDropdownOpen] = useState(false);
  const [donorError, setDonorError] = useState('');
  const [duplicateMatch, setDuplicateMatch] = useState<Donation | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setDonorError('');
    setDonorDropdownOpen(false);
    setDuplicateMatch(null);
    if (editingDonation) {
      setForm({
        donor_id: editingDonation.donor_id,
        fund_id: editingDonation.fund_id,
        donation_date: editingDonation.donation_date,
        amount: editingDonation.amount,
        tax_deductible_amount: editingDonation.tax_deductible_amount,
        payment_method: editingDonation.payment_method,
        reference_number: editingDonation.reference_number,
        donation_type: editingDonation.donation_type,
        campaign_name: editingDonation.campaign_name,
        is_anonymous: editingDonation.is_anonymous,
        goods_services_provided: editingDonation.goods_services_provided,
        goods_services_description: editingDonation.goods_services_description,
        goods_services_value: editingDonation.goods_services_value,
        in_kind_description: editingDonation.in_kind_description,
        tribute_type: editingDonation.tribute_type,
        tribute_name: editingDonation.tribute_name,
        personal_delivery: Boolean(editingDonation.personal_delivery),
        thank_you_status: editingDonation.thank_you_status,
        thank_you_sent_date: editingDonation.thank_you_sent_date,
        thank_you_method: editingDonation.thank_you_method,
        thank_you_sent_by: editingDonation.thank_you_sent_by || org.signatory_name,
        receipt_number: editingDonation.receipt_number,
        notes: editingDonation.notes,
      });
      setAmountText(
        isUnvaluedInKindDonation(editingDonation) ? '' : String(editingDonation.amount)
      );
      const existing = donors.find((d) => d.id === editingDonation.donor_id);
      setDonorSearch(existing ? formatDonorLabel(existing) : '');
    } else {
      const def = makeDefault(preselectedDonorId);
      setForm(def);
      setAmountText(String(def.amount));
      const pre = preselectedDonorId
        ? donors.find((d) => d.id === preselectedDonorId)
        : undefined;
      setDonorSearch(pre ? formatDonorLabel(pre) : '');
    }
    // Only initialize form state when opening the modal or switching target record
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingDonation?.id, preselectedDonorId]);

  const findExactDonorMatch = React.useCallback(
    (rawQuery: string): Donor | undefined => {
      const q = rawQuery.trim().toLowerCase();
      if (!q) return undefined;
      const exactMatches = donors.filter((d) => {
        const label = formatDonorLabel(d).trim().toLowerCase();
        const display = (d.display_name || '').trim().toLowerCase();
        const envelope = (d.envelope_name || '').trim().toLowerCase();
        const full = `${d.first_name || ''} ${d.last_name || ''}`.trim().toLowerCase();
        const orgName = (d.organization_name || '').trim().toLowerCase();
        return (
          label === q ||
          display === q ||
          envelope === q ||
          (full !== '' && full === q) ||
          (orgName !== '' && orgName === q)
        );
      });
      return exactMatches.length === 1 ? exactMatches[0] : undefined;
    },
    [donors]
  );

  const matchingDonors = React.useMemo(() => {
    const q = donorSearch.trim().toLowerCase();
    const alphabetical = [...donors].sort((a, b) =>
      (a.display_name || '').localeCompare(b.display_name || '')
    );
    if (!q) return alphabetical.slice(0, 250);
    return alphabetical
      .filter((d) => {
        const hay = [
          d.display_name,
          d.envelope_name,
          d.first_name,
          d.last_name,
          d.organization_name,
          d.email,
          d.city,
          d.state,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 250);
  }, [donors, donorSearch]);

  const sym = org.currency_symbol || '$';
  const configuredIncrement = Number(org.gift_amount_increment);
  const giftAmountIncrement =
    Number.isFinite(configuredIncrement) && configuredIncrement > 0
      ? configuredIncrement
      : 1;
  const isInKind =
    form.payment_method === 'In-Kind' || form.donation_type === 'In-Kind';

  const handleAmountOrBenefitChange = (
    nextAmount: number,
    goodsProvided: boolean,
    goodsValue: number
  ) => {
    const deductible = Math.max(0, Math.round((nextAmount - (goodsProvided ? goodsValue : 0)) * 100) / 100);
    setForm((prev) => ({
      ...prev,
      amount: nextAmount,
      goods_services_provided: goodsProvided,
      goods_services_value: goodsValue,
      tax_deductible_amount: deductible,
    }));
  };

  const stepGiftAmount = (direction: 1 | -1) => {
    const parsed = Number(amountText);
    const curr =
      amountText.trim() !== '' && Number.isFinite(parsed)
        ? parsed
        : Number(form.amount || 0);
    const next = Math.max(
      0,
      Math.round((curr + direction * giftAmountIncrement) * 100) / 100
    );
    const hasCents = Math.round(next * 100) % 100 !== 0;
    setAmountText(hasCents ? next.toFixed(2) : String(next));
    handleAmountOrBenefitChange(
      next,
      form.goods_services_provided,
      form.goods_services_value
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let resolvedDonorId = form.donor_id;
    let resolvedDonor: Donor | undefined = resolvedDonorId
      ? donors.find((d) => d.id === resolvedDonorId)
      : undefined;

    if (!resolvedDonorId) {
      const autoMatched =
        findExactDonorMatch(donorSearch) ||
        (donorSearch.trim() && matchingDonors.length === 1 ? matchingDonors[0] : undefined);
      if (autoMatched) {
        resolvedDonorId = autoMatched.id;
        resolvedDonor = autoMatched;
        setDonorSearch(formatDonorLabel(autoMatched));
      }
    }

    if (!resolvedDonorId) {
      setDonorError(
        donorSearch.trim() && matchingDonors.length === 0
          ? `No donor or anonymous code matches "${donorSearch.trim()}". Select from the list or add the code in Admin Console.`
          : 'Please select a donor from the search results.'
      );
      setDonorDropdownOpen(true);
      return;
    }

    const payload: DonationInput = {
      ...form,
      donor_id: resolvedDonorId,
      ...(resolvedDonor?.is_anonymous_default && !editingDonation
        ? { is_anonymous: true }
        : {}),
    };

    const match = existingDonations.find(
      (dn) =>
        dn.id !== editingDonation?.id &&
        dn.donor_id === payload.donor_id &&
        dn.donation_date === payload.donation_date &&
        Math.abs(Number(dn.amount) - Number(payload.amount)) < 0.005
    );
    if (match) {
      setForm(payload);
      setDuplicateMatch(match);
      return;
    }
    await onSave(payload, editingDonation?.id);
    onClose();
  };

  return (
    <>
    <Modal
      open={open}
      title={editingDonation ? 'Edit Donation Record' : 'Record New Donation'}
      subtitle="Log contribution details, fund designation, tax deductibility, and thank-you acknowledgment status"
      maxWidthClass="max-w-3xl"
      onClose={onClose}
    >
      {donors.length === 0 ? (
        <div className="p-6 text-center text-sm text-slate-600">
          Please add at least one Donor before recording a donation.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <label className={labelCls}>Donor *</label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  role="combobox"
                  aria-expanded={donorDropdownOpen}
                  aria-autocomplete="list"
                  placeholder="Search donor by name, email, or city..."
                  className={`${inputCls} pl-9 pr-8`}
                  value={donorSearch}
                  onFocus={() => setDonorDropdownOpen(true)}
                  onBlur={(e) => {
                    const blurredVal = e.currentTarget.value;
                    // Delay closing so click on a dropdown option registers first
                    setTimeout(() => {
                      setDonorDropdownOpen(false);
                      const exact = findExactDonorMatch(blurredVal);
                      if (exact) {
                        setDonorSearch(formatDonorLabel(exact));
                        setDonorError('');
                        setForm((prev) =>
                          prev.donor_id
                            ? prev
                            : {
                                ...prev,
                                donor_id: exact.id,
                                ...(exact.is_anonymous_default && !editingDonation
                                  ? { is_anonymous: true }
                                  : {}),
                              }
                        );
                      }
                    }, 150);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDonorSearch(val);
                    setDonorError('');
                    setDonorDropdownOpen(true);
                    const exact = findExactDonorMatch(val);
                    if (exact) {
                      setForm((prev) => ({
                        ...prev,
                        donor_id: exact.id,
                        ...(exact.is_anonymous_default && !editingDonation
                          ? { is_anonymous: true }
                          : {}),
                      }));
                    } else {
                      const selected = donors.find((d) => d.id === form.donor_id);
                      if (!selected || formatDonorLabel(selected) !== val) {
                        setForm((prev) => ({ ...prev, donor_id: 0 }));
                      }
                    }
                  }}
                />
                {donorSearch && (
                  <button
                    type="button"
                    aria-label="Clear donor search"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setDonorSearch('');
                      setDonorError('');
                      setForm((prev) => ({ ...prev, donor_id: 0 }));
                      setDonorDropdownOpen(true);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {donorDropdownOpen && (
                <div className="absolute z-30 mt-1 w-full max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                  {matchingDonors.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-slate-500">
                      No matching donors found.
                    </div>
                  ) : (
                    matchingDonors.map((d) => {
                      const selected = d.id === form.donor_id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setForm((prev) => ({
                              ...prev,
                              donor_id: d.id,
                              ...(d.is_anonymous_default && !editingDonation
                                ? { is_anonymous: true }
                                : {}),
                            }));
                            setDonorSearch(formatDonorLabel(d));
                            setDonorError('');
                            setDonorDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs hover:bg-emerald-50 flex items-center justify-between gap-2 ${
                            selected ? 'bg-emerald-50 font-semibold text-emerald-900' : 'text-slate-700'
                          }`}
                        >
                          <span className="truncate">{d.display_name}</span>
                          {(d.city || d.state) && (
                            <span className="text-[11px] text-slate-400 shrink-0">
                              {[d.city, d.state].filter(Boolean).join(', ')}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
              {donorError && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">{donorError}</p>
              )}
            </div>
            <div>
              <label className={labelCls}>Designated Fund</label>
              <select
                className={inputCls}
                value={form.fund_id ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    fund_id: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">General / Unassigned</option>
                {funds.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} {f.is_restricted ? '(Restricted)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className={labelCls}>Donation Date *</label>
              <input
                type="date"
                required
                className={inputCls}
                value={form.donation_date}
                onChange={(e) => setForm({ ...form, donation_date: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>
                {isInKind ? `Estimated Value (${sym}) — Optional` : `Gift Amount (${sym}) *`}
              </label>
              <div className="relative">
                <input
                  type="number"
                  required={!isInKind}
                  min="0"
                  step="any"
                  inputMode="decimal"
                  className={`${inputCls} pr-8 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
                  value={amountText}
                  placeholder={isInKind ? 'Optional (no $ value)' : '0.00'}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      stepGiftAmount(1);
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      stepGiftAmount(-1);
                    }
                  }}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setAmountText(raw);
                    const parsed = raw.trim() === '' ? 0 : Number(raw);
                    if (Number.isFinite(parsed) && parsed >= 0) {
                      handleAmountOrBenefitChange(
                        parsed,
                        form.goods_services_provided,
                        form.goods_services_value
                      );
                    }
                  }}
                />
                <div className="absolute inset-y-0 right-1 flex flex-col justify-center">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => stepGiftAmount(1)}
                    title={`Increase by ${formatCurrency(giftAmountIncrement, sym)}`}
                    aria-label={`Increase gift amount by ${formatCurrency(giftAmountIncrement, sym)}`}
                    className="px-1 py-0.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-t leading-none"
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => stepGiftAmount(-1)}
                    title={`Decrease by ${formatCurrency(giftAmountIncrement, sym)}`}
                    aria-label={`Decrease gift amount by ${formatCurrency(giftAmountIncrement, sym)}`}
                    className="px-1 py-0.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-b leading-none"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
            <div>
              <label className={labelCls}>Payment Method</label>
              <select
                className={inputCls}
                value={form.payment_method}
                onChange={(e) => {
                  const nextMethod = e.target.value as PaymentMethod;
                  const switchingToInKind = nextMethod === 'In-Kind' && !isInKind && !editingDonation;
                  if (switchingToInKind) {
                    setAmountText('');
                  }
                  setForm({
                    ...form,
                    payment_method: nextMethod,
                    donation_type:
                      nextMethod === 'In-Kind' ? 'In-Kind' : form.donation_type,
                    ...(switchingToInKind ? { amount: 0, tax_deductible_amount: 0 } : {}),
                  });
                }}
              >
                <option value="Check">Check</option>
                <option value="Credit/Debit Card">Credit/Debit Card</option>
                <option value="ACH / Bank Transfer">ACH / Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Online Portal">Online Portal</option>
                <option value="Donor-Advised Fund">Donor-Advised Fund</option>
                <option value="Stock / Securities">Stock / Securities</option>
                <option value="In-Kind">In-Kind Gift</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Check / Ref #</label>
              <input
                className={inputCls}
                value={form.reference_number}
                onChange={(e) => setForm({ ...form, reference_number: e.target.value })}
                placeholder="CHK-1042"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Gift Type</label>
              <select
                className={inputCls}
                value={form.donation_type}
                onChange={(e) => {
                  const nextType = e.target.value as DonationType;
                  const switchingToInKind = nextType === 'In-Kind' && !isInKind && !editingDonation;
                  if (switchingToInKind) {
                    setAmountText('');
                  }
                  setForm({
                    ...form,
                    donation_type: nextType,
                    payment_method:
                      nextType === 'In-Kind' ? 'In-Kind' : form.payment_method,
                    ...(switchingToInKind ? { amount: 0, tax_deductible_amount: 0 } : {}),
                  });
                }}
              >
                <option value="One-Time">One-Time</option>
                <option value="Recurring">Recurring / Monthly</option>
                <option value="Pledge Payment">Pledge Payment</option>
                <option value="Matching Gift">Employer Matching Gift</option>
                <option value="Event / Sponsorship">Event / Sponsorship</option>
                <option value="In-Kind">In-Kind Goods/Services</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Appeal / Campaign Name</label>
              <input
                className={inputCls}
                value={form.campaign_name}
                onChange={(e) => setForm({ ...form, campaign_name: e.target.value })}
                placeholder="e.g., Year-End Appeal 2026"
              />
            </div>
            <div>
              <label className={labelCls}>Receipt # (auto if blank)</label>
              <input
                className={inputCls}
                value={form.receipt_number}
                onChange={(e) => setForm({ ...form, receipt_number: e.target.value })}
                placeholder="Auto-generated"
              />
            </div>
          </div>

          {isInKind && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-1.5">
              <label className={labelCls}>In-Kind Item Description *</label>
              <input
                required
                className={inputCls}
                value={form.in_kind_description}
                onChange={(e) =>
                  setForm({ ...form, in_kind_description: e.target.value })
                }
                placeholder="e.g., 12 boxes of framing lumber, 1 commercial printer"
              />
              <p className="text-[11px] text-amber-800">
                IRS compliance: Describe the donated items; leave Estimated Value blank to record without assigning a dollar value.
              </p>
            </div>
          )}

          {/* Tribute & Quid Pro Quo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Tribute / Memorial</label>
              <select
                className={inputCls}
                value={form.tribute_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    tribute_type: e.target.value as DonationInput['tribute_type'],
                  })
                }
              >
                <option value="">None</option>
                <option value="In Honor Of">In Honor Of</option>
                <option value="In Memory Of">In Memory Of</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Honoree Name</label>
              <input
                className={inputCls}
                disabled={!form.tribute_type}
                value={form.tribute_name}
                onChange={(e) => setForm({ ...form, tribute_name: e.target.value })}
                placeholder={form.tribute_type ? 'Enter honoree full name' : 'Select tribute type first'}
              />
            </div>
          </div>

          <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.goods_services_provided}
                  onChange={(e) =>
                    handleAmountOrBenefitChange(
                      form.amount,
                      e.target.checked,
                      form.goods_services_value
                    )
                  }
                  className="rounded border-slate-300 text-emerald-600"
                />
                Goods or services were provided in exchange (e.g., Gala dinner tickets)
              </label>
              <span className="text-xs font-semibold text-emerald-800">
                Tax-Deductible Portion: {formatCurrency(form.tax_deductible_amount, sym)}
              </span>
            </div>
            {form.goods_services_provided && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className={labelCls}>Description of Benefit Provided</label>
                  <input
                    className={inputCls}
                    value={form.goods_services_description}
                    onChange={(e) =>
                      setForm({ ...form, goods_services_description: e.target.value })
                    }
                    placeholder="e.g., 2 Gala Dinner Seats"
                  />
                </div>
                <div>
                  <label className={labelCls}>Fair Market Value ({sym})</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={inputCls}
                    value={form.goods_services_value}
                    onChange={(e) =>
                      handleAmountOrBenefitChange(
                        form.amount,
                        true,
                        Number(e.target.value)
                      )
                    }
                  />
                </div>
              </div>
            )}
          </div>

          {/* Thank-You Letter Tracking */}
          <div className="bg-amber-50/60 rounded-xl p-3.5 border border-amber-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
                Thank-You Letter &amp; Receipt Tracking
              </p>
              <label
                className="inline-flex items-center gap-2 text-xs font-semibold text-amber-950 bg-white/80 px-2.5 py-1 rounded-lg border border-amber-300 cursor-pointer select-none"
                title="Leave name/address, salutation, and script signature blank when printing so they can be hand-written and hand-delivered"
              >
                <input
                  type="checkbox"
                  checked={Boolean(form.personal_delivery)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((prev) => ({
                      ...prev,
                      personal_delivery: checked,
                      ...(checked
                        ? {
                            thank_you_status: 'Pending',
                            thank_you_sent_date: '',
                          }
                        : {}),
                    }));
                  }}
                  className="rounded border-amber-400 text-emerald-600"
                />
                Personal Delivery?
              </label>
            </div>
            {form.personal_delivery && (
              <p className="text-[11px] text-amber-900 bg-amber-100/60 border border-amber-200 rounded-lg px-2.5 py-1.5">
                <strong>Personal Delivery active:</strong> Printed Thank-You letters and Year-End Tax Statements will omit the recipient name/address block, salutation, and script signature for handwritten completion, and Delivery Method will automatically record as <strong>Hand-Delivered</strong> when printed.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className={labelCls}>Thank-You Status</label>
                <select
                  className={inputCls}
                  value={form.thank_you_status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as ThankYouStatus;
                    setForm((prev) => ({
                      ...prev,
                      thank_you_status: nextStatus,
                      thank_you_sent_date:
                        nextStatus === 'Sent'
                          ? prev.thank_you_sent_date || todayIso()
                          : '',
                      thank_you_method:
                        nextStatus === 'Sent'
                          ? prev.thank_you_method ||
                            (prev.personal_delivery ? 'Hand-Delivered' : 'Mail / Printed Letter')
                          : prev.personal_delivery
                            ? prev.thank_you_method
                            : '',
                    }));
                  }}
                >
                  <option value="Pending">Pending Letter</option>
                  <option value="Sent">Sent</option>
                  <option value="Not Required">Not Required</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Date Sent</label>
                <input
                  type="date"
                  className={inputCls}
                  disabled={form.thank_you_status !== 'Sent'}
                  value={form.thank_you_sent_date}
                  onChange={(e) => setForm({ ...form, thank_you_sent_date: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>Delivery Method</label>
                <select
                  className={inputCls}
                  disabled={form.thank_you_status !== 'Sent' && !form.personal_delivery}
                  value={form.thank_you_method}
                  onChange={(e) =>
                    setForm({ ...form, thank_you_method: e.target.value as ThankYouMethod })
                  }
                >
                  <option value="">Select...</option>
                  <option value="Mail / Printed Letter">Mail / Printed Letter</option>
                  <option value="Email">Email</option>
                  <option value="Hand-Delivered">Hand-Delivered</option>
                  <option value="Phone Call">Phone Call</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Signed / Sent By</label>
                <input
                  className={inputCls}
                  disabled={form.thank_you_status !== 'Sent'}
                  value={form.thank_you_sent_by}
                  onChange={(e) => setForm({ ...form, thank_you_sent_by: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div>
            <label className={labelCls}>Internal Gift Notes</label>
            <textarea
              rows={2}
              className={inputCls}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional check memo, stock transfer details, or special instructions..."
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
            >
              {editingDonation ? 'Update Donation' : 'Save Donation'}
            </button>
          </div>
        </form>
      )}
    </Modal>

    <ConfirmModal
      open={Boolean(duplicateMatch)}
      title="Possible Duplicate Donation"
      danger={false}
      message={
        duplicateMatch
          ? `A matching donation already exists in the Ledger:\n• Donor: ${duplicateMatch.donor_display_name}\n• Date: ${formatDateDisplay(duplicateMatch.donation_date)}\n• Amount: ${formatCurrency(duplicateMatch.amount, sym)}\n• Details: ${duplicateMatch.fund_name || 'No Fund'} • ${duplicateMatch.payment_method}${duplicateMatch.receipt_number ? ` • Receipt ${duplicateMatch.receipt_number}` : ''}\n\nPlease confirm this donation is not a duplicate entry before saving.`
          : ''
      }
      confirmLabel="Not a Duplicate — Save Donation"
      onCancel={() => setDuplicateMatch(null)}
      onConfirm={async () => {
        setDuplicateMatch(null);
        await onSave(form, editingDonation?.id);
        onClose();
      }}
    />
    </>
  );
};

export const DonationsView: React.FC<{
  donations: Donation[];
  donors: Donor[];
  funds: Fund[];
  org: OrgSettings;
  onSaveDonation: (input: DonationInput, id?: number) => Promise<void>;
  onDeleteDonation: (id: number) => Promise<void>;
  onMarkThankYouSent: (
    ids: number[],
    sentDate: string,
    method: ThankYouMethod,
    sentBy: string
  ) => Promise<void>;
  onRecordPersonalDeliveryPrint?: (ids: number[]) => Promise<void>;
  onExportCsv: () => Promise<void>;
  onExportPdf: (filename: string) => Promise<void>;
  onPrint: () => Promise<void>;
  initialEditingDonation?: Donation | null;
  onClearInitialEditingDonation?: () => void;
}> = ({
  donations,
  donors,
  funds,
  org,
  onSaveDonation,
  onDeleteDonation,
  onMarkThankYouSent,
  onRecordPersonalDeliveryPrint,
  onExportCsv,
  onExportPdf,
  onPrint,
  initialEditingDonation,
  onClearInitialEditingDonation,
}) => {
  const [search, setSearch] = useState('');
  const [fundFilter, setFundFilter] = useState('All');
  const [tyFilter, setTyFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingDonation, setEditingDonation] = useState<Donation | null>(null);
  const [letterDonation, setLetterDonation] = useState<Donation | null>(null);

  React.useEffect(() => {
    if (initialEditingDonation) {
      setEditingDonation(initialEditingDonation);
      setFormOpen(true);
      onClearInitialEditingDonation?.();
    }
  }, [initialEditingDonation, onClearInitialEditingDonation]);
  const [deleteTarget, setDeleteTarget] = useState<Donation | null>(null);
  const [duplicatesFirst, setDuplicatesFirst] = useState(false);
  const tableScrollRef = React.useRef<HTMLDivElement | null>(null);
  type DonationSortKey = 'date' | 'donor' | 'fund' | 'method' | 'amount' | 'thank_you';
  const [sortKey, setSortKey] = useState<DonationSortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const toggleSort = (key: DonationSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'date' || key === 'amount' ? 'desc' : 'asc');
    }
  };

  const sym = org.currency_symbol || '$';
  const donorById = new Map(donors.map((d) => [d.id, d]));

  const filtered = donations.filter((dn) => {
    if (fundFilter !== 'All' && String(dn.fund_id || '') !== fundFilter) return false;
    if (tyFilter !== 'All' && dn.thank_you_status !== tyFilter) return false;
    if (startDate && dn.donation_date < startDate) return false;
    if (endDate && dn.donation_date > endDate) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const donor = donorById.get(dn.donor_id);
      const candidates = [
        donor?.first_name,
        donor?.last_name,
        donor?.organization_name,
        donor?.envelope_name,
        donor?.display_name || dn.donor_display_name,
        dn.receipt_number,
        dn.reference_number,
        dn.campaign_name,
      ]
        .filter((val): val is string => Boolean(val))
        .map((val) => val.trim().toLowerCase());
      if (!candidates.some((val) => val.includes(q))) return false;
    }
    return true;
  });

  const totalAmount = filtered.reduce((acc, d) => acc + d.amount, 0);
  const pendingCount = filtered.filter((d) => d.thank_you_status === 'Pending').length;

  // Identify exact duplicate donations (matching Donor, Date, Exact Amount, Fund, Payment Method, and In-Kind item)
  const { duplicateIds, duplicateGroupOrder } = React.useMemo(() => {
    const groups = new Map<string, Donation[]>();
    for (const dn of filtered) {
      const donorKey =
        (dn.donor_display_name || '').trim().toLowerCase() || `id:${dn.donor_id}`;
      const amountCents = Math.round(Number(dn.amount || 0) * 100);
      const fundKey = String(dn.fund_id ?? '');
      const methodKey = (dn.payment_method || '').trim().toLowerCase();
      const inKindKey = isUnvaluedInKindDonation(dn)
        ? (dn.in_kind_description || '').trim().toLowerCase()
        : '';
      const key = `${donorKey}|${dn.donation_date}|${amountCents}|${fundKey}|${methodKey}|${inKindKey}`;
      const bucket = groups.get(key);
      if (bucket) {
        bucket.push(dn);
      } else {
        groups.set(key, [dn]);
      }
    }

    const dupIds = new Set<number>();
    const dupGroups: Array<{ key: string; latestDate: string; donorName: string; amount: number; items: Donation[] }> = [];
    for (const [key, list] of groups.entries()) {
      if (list.length > 1) {
        for (const item of list) {
          dupIds.add(item.id);
        }
        dupGroups.push({
          key,
          latestDate: list[0].donation_date || '',
          donorName: list[0].donor_display_name || '',
          amount: list[0].amount || 0,
          items: list,
        });
      }
    }

    dupGroups.sort(
      (a, b) =>
        b.latestDate.localeCompare(a.latestDate) ||
        a.donorName.localeCompare(b.donorName) ||
        b.amount - a.amount
    );

    const orderMap = new Map<number, number>();
    let rank = 0;
    for (const grp of dupGroups) {
      const orderedItems = [...grp.items].sort((a, b) => a.id - b.id);
      for (const item of orderedItems) {
        orderMap.set(item.id, rank++);
      }
    }

    return { duplicateIds: dupIds, duplicateGroupOrder: orderMap };
  }, [filtered]);

  const sorted = [...filtered].sort((a, b) => {
    if (duplicatesFirst) {
      const aDup = duplicateIds.has(a.id);
      const bDup = duplicateIds.has(b.id);
      if (aDup !== bDup) {
        return aDup ? -1 : 1;
      }
      if (aDup && bDup) {
        return (duplicateGroupOrder.get(a.id) ?? 0) - (duplicateGroupOrder.get(b.id) ?? 0);
      }
    }

    let cmp = 0;
    if (sortKey === 'date') {
      cmp = (a.donation_date || '').localeCompare(b.donation_date || '') || a.id - b.id;
    } else if (sortKey === 'donor') {
      cmp = (a.donor_display_name || '').localeCompare(b.donor_display_name || '');
    } else if (sortKey === 'fund') {
      cmp = (a.fund_name || '').localeCompare(b.fund_name || '');
    } else if (sortKey === 'method') {
      cmp = (a.payment_method || '').localeCompare(b.payment_method || '');
    } else if (sortKey === 'amount') {
      cmp = (a.amount || 0) - (b.amount || 0);
    } else if (sortKey === 'thank_you') {
      cmp = (a.thank_you_status || '').localeCompare(b.thank_you_status || '');
    }
    return sortDir === 'asc' ? cmp : -cmp;
  });

  return (
    <div className="flex flex-col lg:h-full min-h-0 gap-4 sm:gap-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-emerald-600" />
            Donations Ledger &amp; Receipts
          </h1>
          <p className="text-sm text-slate-500">
            Track every contribution, payment method, tax-deductible receipt, and thank-you letter status
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingDonation(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Record Donation
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 shrink-0">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className={`${inputCls} pl-9`}
            placeholder="Search donor, receipt #, check #, campaign..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className={inputCls}
          value={fundFilter}
          onChange={(e) => setFundFilter(e.target.value)}
        >
          <option value="All">All Funds</option>
          {funds.map((f) => (
            <option key={f.id} value={String(f.id)}>
              {f.name}
            </option>
          ))}
        </select>
        <select
          className={inputCls}
          value={tyFilter}
          onChange={(e) => setTyFilter(e.target.value)}
        >
          <option value="All">All Thank-You Statuses</option>
          <option value="Pending">Pending Thank-You</option>
          <option value="Sent">Thank-You Sent</option>
          <option value="Not Required">Not Required</option>
        </select>
        <input
          type="date"
          className={inputCls}
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          title="From Date"
        />
        <input
          type="date"
          className={inputCls}
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          title="Through Date"
        />
      </div>

      {/* Summary Strip */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 bg-emerald-950 text-white rounded-xl px-5 py-3 text-xs shrink-0">
        <div className="flex flex-wrap items-center gap-6">
          <span>
            Showing <strong>{filtered.length}</strong> donation{filtered.length === 1 ? '' : 's'}
          </span>
          <span>
            Total Amount: <strong className="text-emerald-300 text-sm">{formatCurrency(totalAmount, sym)}</strong>
          </span>
          <span>
            Pending Thank-You Letters: <strong className="text-amber-300">{pendingCount}</strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 ml-auto">
          {(search || fundFilter !== 'All' || tyFilter !== 'All' || startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFundFilter('All');
                setTyFilter('All');
                setStartDate('');
                setEndDate('');
              }}
              className="text-emerald-300 hover:underline font-medium"
            >
              Reset Filters
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !duplicatesFirst;
              setDuplicatesFirst(next);
              if (next) {
                tableScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            title={
              duplicatesFirst
                ? 'Click to return to normal sort order'
                : 'Search for exact duplicate donations and group them at the top of the table'
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              duplicatesFirst
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300 shadow-xs'
                : 'bg-emerald-800/90 hover:bg-emerald-700 text-white border-emerald-600/80'
            }`}
          >
            <CopyCheck className="w-3.5 h-3.5" />
            {duplicatesFirst ? (
              <>
                {duplicateIds.size > 0
                  ? `Duplicates at Top (${duplicateIds.size})`
                  : 'No Exact Duplicates Found'}
                <X className="w-3.5 h-3.5 ml-0.5" />
              </>
            ) : (
              'Find Exact Duplicates'
            )}
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="no-print bg-white rounded-xl border border-slate-200 shadow-xs flex-1 min-h-[22rem] lg:min-h-0 flex flex-col overflow-hidden">
        <div ref={tableScrollRef} className="flex-1 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className={getTableHeaderClass(org.table_header_theme, true)}>
              <tr>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Date / Receipt
                    <SortIndicator active={sortKey === 'date'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('donor')}
                    className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Donor
                    <SortIndicator active={sortKey === 'donor'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('fund')}
                    className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Fund &amp; Campaign
                    <SortIndicator active={sortKey === 'fund'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('method')}
                    className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Method
                    <SortIndicator active={sortKey === 'method'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="inline-flex items-center justify-end hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Amount
                    <SortIndicator active={sortKey === 'amount'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('thank_you')}
                    className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                  >
                    Thank-You Status
                    <SortIndicator active={sortKey === 'thank_you'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sorted.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No donations match your current filter criteria.
                  </td>
                </tr>
              ) : (
                sorted.map((dn) => {
                  const isDupHighlighted = duplicatesFirst && duplicateIds.has(dn.id);
                  return (
                  <tr
                    key={dn.id}
                    className={`transition ${
                      isDupHighlighted
                        ? 'bg-amber-50 hover:bg-amber-100/70'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-slate-900 text-xs">
                          {formatDateDisplay(dn.donation_date)}
                        </span>
                        {isDupHighlighted && (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-300">
                            Duplicate
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {dn.receipt_number}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 text-sm">
                        {dn.donor_display_name}
                      </div>
                      {dn.tribute_type && dn.tribute_name && (
                        <span className="inline-block text-[11px] text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded mt-0.5">
                          {dn.tribute_type} {dn.tribute_name}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-800">{dn.fund_name}</div>
                      {dn.campaign_name && (
                        <div className="text-slate-400">{dn.campaign_name}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{dn.payment_method}</div>
                      {dn.in_kind_description && (
                        <div className="text-[11px] text-amber-700 font-medium">
                          {dn.in_kind_description}
                        </div>
                      )}
                      {dn.reference_number && (
                        <div className="text-[11px] text-slate-400 font-mono">
                          {dn.reference_number}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {isUnvaluedInKindDonation(dn) ? (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                          In-Kind (Non-Cash)
                        </span>
                      ) : (
                        <>
                          <div className="font-bold text-slate-900">
                            {formatCurrency(dn.amount, sym)}
                          </div>
                          {dn.goods_services_provided && (
                            <div className="text-[10px] text-slate-400">
                              Ded: {formatCurrency(dn.tax_deductible_amount, sym)}
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1">
                        <ThankYouBadge
                          status={dn.thank_you_status}
                          sentDate={dn.thank_you_sent_date}
                        />
                        {dn.personal_delivery && (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                            Personal Delivery
                          </span>
                        )}
                      </div>
                      {dn.thank_you_method && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          via {dn.thank_you_method}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setLetterDonation(dn)}
                          className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                          title="Generate / Print Thank-You Letter & Tax Receipt"
                        >
                          <FileCheck2 className="w-4 h-4" />
                        </button>
                        {dn.thank_you_status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              onMarkThankYouSent(
                                [dn.id],
                                todayIso(),
                                dn.personal_delivery ? 'Hand-Delivered' : 'Mail / Printed Letter',
                                org.signatory_name
                              )
                            }
                            className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50"
                            title="Quick Mark Thank-You Sent Today"
                          >
                            <MailCheck className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDonation(dn);
                            setFormOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          title="Edit Donation"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(dn)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete Donation"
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

      {/* Printable Single Letter Overlay when open */}
      {letterDonation && (
        <div className="thank-you-letter-page bg-white rounded-xl border border-slate-300 shadow-lg p-4 sm:p-8 max-w-3xl mx-auto overflow-x-auto">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 pb-5 mb-6 border-b border-slate-200">
            <div>
              <span className="text-xs font-bold uppercase text-emerald-700">
                Official Thank-You Letter &amp; Tax Receipt Preview
              </span>
              <p className="text-xs text-slate-500">
                Receipt {letterDonation.receipt_number} • {letterDonation.donor_display_name}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {letterDonation.thank_you_status !== 'Sent' && (
                <button
                  type="button"
                  onClick={async () => {
                    const deliveryMethod: ThankYouMethod = letterDonation.personal_delivery
                      ? 'Hand-Delivered'
                      : 'Mail / Printed Letter';
                    await onMarkThankYouSent(
                      [letterDonation.id],
                      todayIso(),
                      deliveryMethod,
                      org.signatory_name
                    );
                    setLetterDonation({
                      ...letterDonation,
                      thank_you_status: 'Sent',
                      thank_you_sent_date: todayIso(),
                      thank_you_method: deliveryMethod,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                >
                  <MailCheck className="w-3.5 h-3.5" />
                  Mark Letter Sent
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await onExportPdf(
                    `ThankYou-${letterDonation.receipt_number || letterDonation.id}.pdf`
                  );
                  if (letterDonation.personal_delivery) {
                    await onRecordPersonalDeliveryPrint?.([letterDonation.id]);
                    setLetterDonation((prev) =>
                      prev ? { ...prev, thank_you_method: 'Hand-Delivered' } : prev
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                <FileDown className="w-3.5 h-3.5" />
                Save PDF
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onPrint();
                  if (letterDonation.personal_delivery) {
                    await onRecordPersonalDeliveryPrint?.([letterDonation.id]);
                    setLetterDonation((prev) =>
                      prev ? { ...prev, thank_you_method: 'Hand-Delivered' } : prev
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button
                type="button"
                onClick={() => setLetterDonation(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close Preview
              </button>
            </div>
          </div>

          {/* Printable Letterhead Content */}
          <ThankYouLetterSheet
            donation={letterDonation}
            org={org}
            letterDate={todayIso()}
          />
        </div>
      )}

      <DonationFormModal
        open={formOpen}
        editingDonation={editingDonation}
        donors={donors}
        existingDonations={donations}
        funds={funds}
        org={org}
        onClose={() => setFormOpen(false)}
        onSave={onSaveDonation}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Donation Record"
        message={`Delete donation ${deleteTarget?.receipt_number} (${formatCurrency(
          deleteTarget?.amount,
          sym
        )}) from ${deleteTarget?.donor_display_name}?`}
        confirmLabel="Delete Donation"
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteDonation(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
