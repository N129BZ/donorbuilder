import React, { useState } from 'react';
import {
  MailCheck,
  Printer,
  FileDown,
  CheckSquare,
  Square,
  Sparkles,
  Image as ImageIcon,
  RotateCcw,
  Save,
  Pencil,
  Trash2,
} from 'lucide-react';
import type {
  Donation,
  OrgSettings,
  ThankYouLogoPosition,
  ThankYouMethod,
  ThankYouSignatureFont,
} from '../../shared/types';
import {
  formatCurrency,
  formatDateDisplay,
  isUnvaluedInKindDonation,
} from '../../shared/formatters';
import { ThankYouLetterSheet } from '../components/ThankYouLetterSheet';
import { ConfirmModal, inputCls, labelCls, SortIndicator, ThankYouBadge, getTableHeaderClass } from '../components/ui';

const todayIso = () => new Date().toISOString().slice(0, 10);

export const ThankYouView: React.FC<{
  donations: Donation[];
  org: OrgSettings;
  onUpdateOrg?: (updated: Partial<OrgSettings>) => Promise<void>;
  onMarkSent: (
    ids: number[],
    sentDate: string,
    method: ThankYouMethod,
    sentBy: string
  ) => Promise<void>;
  onRecordPersonalDeliveryPrint?: (ids: number[]) => Promise<void>;
  onExportPdf: (filename: string) => Promise<void>;
  onPrint: () => Promise<void>;
  onEditDonation?: (donation: Donation) => void;
  onDeleteDonation?: (id: number) => Promise<void>;
}> = ({
  donations,
  org,
  onUpdateOrg,
  onMarkSent,
  onRecordPersonalDeliveryPrint,
  onExportPdf,
  onPrint,
  onEditDonation,
  onDeleteDonation,
}) => {
  const [filterMode, setFilterMode] = useState<'Pending' | 'Sent' | 'All'>('Pending');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<Donation | null>(null);
  const [sentDate, setSentDate] = useState('');
  const [method, setMethod] = useState<ThankYouMethod>('');
  const [sentBy, setSentBy] = useState('');
  const [logoEnabled, setLogoEnabled] = useState(org.thank_you_logo_enabled !== false);
  const [logoPosition, setLogoPosition] = useState<ThankYouLogoPosition>(
    org.thank_you_logo_position || 'top-left'
  );
  const [logoHeight, setLogoHeight] = useState<number>(org.thank_you_logo_height || 56);
  const [logoOffsetX, setLogoOffsetX] = useState<number>(org.thank_you_logo_offset_x || 0);
  const [logoOffsetY, setLogoOffsetY] = useState<number>(org.thank_you_logo_offset_y || 0);
  const [signatureEnabled, setSignatureEnabled] = useState<boolean>(
    Boolean(org.thank_you_signature_enabled)
  );
  const [signatureFont, setSignatureFont] = useState<ThankYouSignatureFont>(
    org.thank_you_signature_font || 'Great Vibes'
  );
  const [signatureText, setSignatureText] = useState<string>(
    org.thank_you_signature_text || ''
  );
  const [signatureSize, setSignatureSize] = useState<number>(
    org.thank_you_signature_size || 32
  );
  const [signatureColor, setSignatureColor] = useState<string>(
    org.thank_you_signature_color || '#1e3a8a'
  );
  const [savingLogo, setSavingLogo] = useState(false);
  type ThankYouSortKey = 'date' | 'donor' | 'fund' | 'amount' | 'status';
  const [sortKey, setSortKey] = useState<ThankYouSortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const toggleSort = (key: ThankYouSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'date' || key === 'amount' ? 'desc' : 'asc');
    }
  };

  React.useEffect(() => {
    setLogoEnabled(org.thank_you_logo_enabled !== false);
    setLogoPosition(org.thank_you_logo_position || 'top-left');
    setLogoHeight(org.thank_you_logo_height || 56);
    setLogoOffsetX(org.thank_you_logo_offset_x || 0);
    setLogoOffsetY(org.thank_you_logo_offset_y || 0);
    setSignatureEnabled(Boolean(org.thank_you_signature_enabled));
    setSignatureFont(org.thank_you_signature_font || 'Great Vibes');
    setSignatureText(org.thank_you_signature_text || '');
    setSignatureSize(org.thank_you_signature_size || 32);
    setSignatureColor(org.thank_you_signature_color || '#1e3a8a');
  }, [
    org.thank_you_logo_enabled,
    org.thank_you_logo_position,
    org.thank_you_logo_height,
    org.thank_you_logo_offset_x,
    org.thank_you_logo_offset_y,
    org.thank_you_signature_enabled,
    org.thank_you_signature_font,
    org.thank_you_signature_text,
    org.thank_you_signature_size,
    org.thank_you_signature_color,
  ]);

  const previewOrg: OrgSettings = {
    ...org,
    thank_you_logo_enabled: logoEnabled,
    thank_you_logo_position: logoPosition,
    thank_you_logo_height: logoHeight,
    thank_you_logo_offset_x: logoOffsetX,
    thank_you_logo_offset_y: logoOffsetY,
    thank_you_signature_enabled: signatureEnabled,
    thank_you_signature_font: signatureFont,
    thank_you_signature_text: signatureText,
    thank_you_signature_size: signatureSize,
    thank_you_signature_color: signatureColor,
  };

  const handleSaveLogoLayout = async () => {
    if (!onUpdateOrg || savingLogo) return;
    setSavingLogo(true);
    try {
      await onUpdateOrg({
        thank_you_logo_enabled: logoEnabled,
        thank_you_logo_position: logoPosition,
        thank_you_logo_height: logoHeight,
        thank_you_logo_offset_x: logoOffsetX,
        thank_you_logo_offset_y: logoOffsetY,
        thank_you_signature_enabled: signatureEnabled,
        thank_you_signature_font: signatureFont,
        thank_you_signature_text: signatureText,
        thank_you_signature_size: signatureSize,
        thank_you_signature_color: signatureColor,
      });
    } finally {
      setSavingLogo(false);
    }
  };

  const hasActiveFilters = Boolean(sentDate || method || sentBy.trim());

  const visibleDonations = donations.filter((d) => {
    if (filterMode !== 'All' && d.thank_you_status !== filterMode) return false;
    if (sentDate && d.thank_you_sent_date !== sentDate) return false;
    if (method && d.thank_you_method !== method) return false;
    if (sentBy.trim()) {
      const q = sentBy.trim().toLowerCase();
      const signer = (d.thank_you_sent_by || '').trim().toLowerCase();
      if (!signer.includes(q)) return false;
    }
    return true;
  });

  const sortedDonations = [...visibleDonations].sort((a, b) => {
    let cmp = 0;
    if (sortKey === 'date') {
      cmp = (a.donation_date || '').localeCompare(b.donation_date || '') || a.id - b.id;
    } else if (sortKey === 'donor') {
      cmp = (a.donor_display_name || '').localeCompare(b.donor_display_name || '');
    } else if (sortKey === 'fund') {
      cmp = (a.fund_name || '').localeCompare(b.fund_name || '');
    } else if (sortKey === 'amount') {
      cmp = (a.amount || 0) - (b.amount || 0);
    } else if (sortKey === 'status') {
      cmp = (a.thank_you_status || '').localeCompare(b.thank_you_status || '');
    }
    return sortDir === 'asc' ? cmp : -cmp;
  });

  // Auto-select pending donations on first load
  React.useEffect(() => {
    const pending = donations
      .filter((d) => d.thank_you_status === 'Pending')
      .map((d) => d.id);
    setSelectedIds(new Set(pending));
  }, [donations.length]);

  const toggleId = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const toggleAllVisible = () => {
    const allSelected =
      visibleDonations.length > 0 && visibleDonations.every((d) => selectedIds.has(d.id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleDonations.map((d) => d.id)));
    }
  };

  const selectedDonations = donations.filter((d) => selectedIds.has(d.id));
  const sym = org.currency_symbol || '$';

  return (
    <div className="space-y-6">
      <style>{`
        @media print {
          @page {
            size: letter;
            margin-top: ${previewOrg.document_top_margin_in ?? 0.75}in;
            margin-bottom: ${previewOrg.document_bottom_margin_in ?? 0.75}in;
            margin-left: 0.75in;
            margin-right: 0.75in;
          }
          .thank-you-letter-page {
            padding: 0 !important;
            max-width: 100% !important;
            min-height: 100vh !important;
          }
        }
      `}</style>
      {/* Control Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <MailCheck className="w-5 h-5 text-emerald-600" />
            Thank-You Letters &amp; Tax Acknowledgments Queue
          </h1>
          <p className="text-sm text-slate-500">
            Track pending acknowledgments, batch-generate personalized letters &amp; IRS receipts, and log sent dates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={selectedDonations.length === 0}
            onClick={async () => {
              const personalIds = selectedDonations
                .filter((d) => d.personal_delivery)
                .map((d) => d.id);
              await onPrint();
              if (personalIds.length > 0) {
                await onRecordPersonalDeliveryPrint?.(personalIds);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-40"
          >
            <Printer className="w-4 h-4" />
            Print Selected Letters ({selectedDonations.length})
          </button>
          <button
            type="button"
            disabled={selectedDonations.length === 0}
            onClick={async () => {
              const personalIds = selectedDonations
                .filter((d) => d.personal_delivery)
                .map((d) => d.id);
              await onExportPdf(`ThankYou-Letters-Batch-${todayIso()}.pdf`);
              if (personalIds.length > 0) {
                await onRecordPersonalDeliveryPrint?.(personalIds);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-40"
          >
            <FileDown className="w-4 h-4" />
            Save Selected Letters as PDF ({selectedDonations.length})
          </button>
        </div>
      </div>

      {/* Queue Controls & Batch Mark Sent Bar */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {(['Pending', 'Sent', 'All'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterMode(tab)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
                  filterMode === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'Pending'
                  ? `Pending Letters (${
                      donations.filter((d) => d.thank_you_status === 'Pending').length
                    })`
                  : tab === 'Sent'
                  ? `Sent History (${
                      donations.filter((d) => d.thank_you_status === 'Sent').length
                    })`
                  : `All Donations (${donations.length})`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className={labelCls}>Sent Date</label>
              <input
                type="date"
                className={`${inputCls} py-1.5 text-xs`}
                value={sentDate}
                onChange={(e) => setSentDate(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>Delivery Method</label>
              <select
                className={`${inputCls} py-1.5 text-xs`}
                value={method}
                onChange={(e) => setMethod(e.target.value as ThankYouMethod)}
              >
                <option value="">Any Method</option>
                <option value="Mail / Printed Letter">Mail / Printed Letter</option>
                <option value="Email">Email</option>
                <option value="Hand-Delivered">Hand-Delivered</option>
                <option value="Phone Call">Phone Call</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Sent / Signed By</label>
              <input
                className={`${inputCls} py-1.5 text-xs`}
                placeholder="Any signer..."
                value={sentBy}
                onChange={(e) => setSentBy(e.target.value)}
              />
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSentDate('');
                  setMethod('');
                  setSentBy('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-600 text-xs font-medium hover:bg-slate-50"
                title="Clear Sent Date, Delivery Method, and Signer filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={async () => {
                await onMarkSent(
                  Array.from(selectedIds),
                  sentDate || todayIso(),
                  method,
                  sentBy.trim() || org.signatory_name || ''
                );
                setSelectedIds(new Set());
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-40"
            >
              <MailCheck className="w-4 h-4" />
              Mark {selectedIds.size} Selected as Sent
            </button>
          </div>
        </div>

        {/* Selection Table */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className={getTableHeaderClass(org.table_header_theme, true)}>
                <tr>
                  <th className="px-3 py-2.5 w-10">
                    <button
                      type="button"
                      onClick={toggleAllVisible}
                      className="hover:opacity-80"
                    >
                      {visibleDonations.length > 0 &&
                      visibleDonations.every((d) => selectedIds.has(d.id)) ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('date')}
                      className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                    >
                      Gift Date
                      <SortIndicator active={sortKey === 'date'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('donor')}
                      className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                    >
                      Donor &amp; Mailing Address
                      <SortIndicator active={sortKey === 'donor'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('fund')}
                      className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                    >
                      Fund
                      <SortIndicator active={sortKey === 'fund'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('amount')}
                      className="inline-flex items-center justify-end hover:opacity-80 cursor-pointer select-none uppercase"
                    >
                      Amount
                      <SortIndicator active={sortKey === 'amount'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center hover:opacity-80 cursor-pointer select-none uppercase"
                    >
                      Current Status
                      <SortIndicator active={sortKey === 'status'} dir={sortDir} />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedDonations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      {hasActiveFilters
                        ? filterMode === 'Pending'
                          ? 'No pending records match the selected Sent Date / Delivery Method / Signer filters (switch to Sent History or All Donations to search sent letters, or click Clear).'
                          : 'No records match the selected Sent Date, Delivery Method, and Signer filters.'
                        : filterMode === 'Pending'
                          ? 'All caught up! Every donation has been acknowledged.'
                          : 'No donations in this view.'}
                    </td>
                  </tr>
                ) : (
                  sortedDonations.map((d) => {
                  const checked = selectedIds.has(d.id);
                  return (
                    <tr
                      key={d.id}
                      onClick={() => toggleId(d.id)}
                      className={`cursor-pointer transition ${
                        checked ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-3 py-2.5">
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {formatDateDisplay(d.donation_date)}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {d.receipt_number}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{d.donor_display_name}</div>
                        <div className="text-slate-500">
                          {[d.donor_address_line1, d.donor_city, d.donor_state, d.donor_postal_code]
                            .filter(Boolean)
                            .join(', ') || 'No street address on file'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        <div>{d.fund_name}</div>
                        {d.in_kind_description && (
                          <div className="text-[11px] text-amber-700">{d.in_kind_description}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                        {isUnvaluedInKindDonation(d) ? (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                            In-Kind
                          </span>
                        ) : (
                          formatCurrency(d.amount, sym)
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <ThankYouBadge
                            status={d.thank_you_status}
                            sentDate={d.thank_you_sent_date}
                          />
                          {d.personal_delivery && (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                              Personal Delivery
                            </span>
                          )}
                        </div>
                        {(d.thank_you_method || d.thank_you_sent_by) && (
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {[
                              d.thank_you_method ? `via ${d.thank_you_method}` : '',
                              d.thank_you_sent_by ? `by ${d.thank_you_sent_by}` : '',
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                          </div>
                        )}
                      </td>
                      <td
                        className="px-3 py-2.5 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditDonation?.(d)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition"
                            title="Edit donation in Donations Ledger"
                            aria-label={`Edit donation ${d.receipt_number || d.id}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(d)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
                            title="Delete donation"
                            aria-label={`Delete donation ${d.receipt_number || d.id}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      </div>

      {/* Live Printable Batch Letters Preview */}
      {selectedDonations.length > 0 && (
        <div className="space-y-6">
          {/* Adjustable Logo Positioning Controls */}
          <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
                <ImageIcon className="w-4 h-4 text-emerald-600" />
                Letterhead Logo &amp; Script Signature
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer mr-2">
                  <input
                    type="checkbox"
                    checked={logoEnabled}
                    onChange={(e) => setLogoEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Show Logo
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setLogoPosition('top-left');
                    setLogoHeight(56);
                    setLogoOffsetX(0);
                    setLogoOffsetY(0);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
                {onUpdateOrg && (
                  <button
                    type="button"
                    disabled={savingLogo}
                    onClick={handleSaveLogoLayout}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingLogo ? 'Saving...' : 'Save Logo Layout'}
                  </button>
                )}
              </div>
            </div>

            {logoEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
                <div>
                  <label className={labelCls}>Alignment</label>
                  <div className="inline-flex rounded-lg bg-slate-100 p-1 w-full">
                    {(
                      [
                        { id: 'top-left', label: 'Left' },
                        { id: 'top-center', label: 'Center' },
                        { id: 'top-right', label: 'Right' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLogoPosition(opt.id)}
                        className={`flex-1 px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                          logoPosition === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Logo Height ({logoHeight}px)</label>
                  <input
                    type="range"
                    min={28}
                    max={120}
                    step={2}
                    value={logoHeight}
                    onChange={(e) => setLogoHeight(Number(e.target.value))}
                    className="w-full accent-emerald-600 mt-2"
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    Horizontal Offset ({logoOffsetX > 0 ? `+${logoOffsetX}` : logoOffsetX}px)
                  </label>
                  <input
                    type="range"
                    min={-120}
                    max={120}
                    step={2}
                    value={logoOffsetX}
                    onChange={(e) => setLogoOffsetX(Number(e.target.value))}
                    className="w-full accent-emerald-600 mt-2"
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    Vertical Offset ({logoOffsetY > 0 ? `+${logoOffsetY}` : logoOffsetY}px)
                  </label>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    step={2}
                    value={logoOffsetY}
                    onChange={(e) => setLogoOffsetY(Number(e.target.value))}
                    className="w-full accent-emerald-600 mt-2"
                  />
                </div>
              </div>
            )}

            {/* Script Signature Line Controls */}
            <div className="border-t border-slate-100 pt-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={signatureEnabled}
                    onChange={(e) => setSignatureEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Insert Script Signature Line Above Signer Line
                </label>
                {signatureEnabled && (
                  <span
                    style={{
                      fontFamily: `'${signatureFont}', cursive`,
                      fontSize: '22px',
                      color: signatureColor,
                    }}
                  >
                    {(signatureText || org.signatory_name || 'Executive Director').trim()}
                  </span>
                )}
              </div>

              {signatureEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className={labelCls}>Script Font</label>
                    <select
                      className={`${inputCls} py-1.5 text-xs`}
                      value={signatureFont}
                      onChange={(e) =>
                        setSignatureFont(e.target.value as ThankYouSignatureFont)
                      }
                    >
                      <option value="Great Vibes">Great Vibes</option>
                      <option value="Alex Brush">Alex Brush</option>
                      <option value="Auto Signature">Auto Signature</option>
                      <option value="Dancing Script">Dancing Script</option>
                      <option value="Marck Script">Marck Script</option>
                      <option value="Satisfy">Satisfy</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Signature Text (Optional Override)</label>
                    <input
                      className={`${inputCls} py-1.5 text-xs`}
                      value={signatureText}
                      onChange={(e) => setSignatureText(e.target.value)}
                      placeholder={org.signatory_name || 'Defaults to Signatory Name'}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Signature Size ({signatureSize}px)</label>
                    <input
                      type="range"
                      min={20}
                      max={56}
                      step={2}
                      value={signatureSize}
                      onChange={(e) => setSignatureSize(Number(e.target.value))}
                      className="w-full accent-emerald-600 mt-2"
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Signature Color</label>
                    <div className="flex items-center gap-1.5 mt-1">
                      {[
                        { hex: '#1e3a8a', label: 'Dark Blue' },
                        { hex: '#0f172a', label: 'Ink Black' },
                        { hex: '#14532d', label: 'Forest Green' },
                        { hex: '#7f1d1d', label: 'Burgundy' },
                      ].map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          title={swatch.label}
                          aria-label={swatch.label}
                          onClick={() => setSignatureColor(swatch.hex)}
                          style={{ backgroundColor: swatch.hex }}
                          className={`w-6 h-6 rounded-full border-2 transition ${
                            signatureColor.toLowerCase() === swatch.hex
                              ? 'border-emerald-500 scale-110'
                              : 'border-white shadow-xs'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom signature color"
                        value={signatureColor}
                        onChange={(e) => setSignatureColor(e.target.value)}
                        className="w-7 h-7 p-0 border border-slate-300 rounded cursor-pointer bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="no-print flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            Print-Ready Letter Preview ({selectedDonations.length} Page
            {selectedDonations.length === 1 ? '' : 's'})
          </div>

          {selectedDonations.map((dn, idx) => (
            <div
              key={dn.id}
              className={`thank-you-letter-page bg-white rounded-xl border border-slate-300 shadow-xs px-4 sm:px-8 max-w-3xl mx-auto overflow-x-auto ${
                idx < selectedDonations.length - 1 ? 'print-page-break' : ''
              }`}
              style={{
                paddingTop: `${previewOrg.document_top_margin_in ?? 0.75}in`,
                paddingBottom: `${previewOrg.document_bottom_margin_in ?? 0.75}in`,
              }}
            >
              <ThankYouLetterSheet
                donation={dn}
                org={previewOrg}
                letterDate={sentDate || todayIso()}
              />
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Donation Record"
        message={`Delete donation ${deleteTarget?.receipt_number || ''} (${
          deleteTarget && isUnvaluedInKindDonation(deleteTarget)
            ? 'In-Kind'
            : formatCurrency(deleteTarget?.amount, sym)
        }) from ${deleteTarget?.donor_display_name}?`}
        confirmLabel="Delete Donation"
        onConfirm={async () => {
          if (deleteTarget && onDeleteDonation) {
            await onDeleteDonation(deleteTarget.id);
            setSelectedIds((prev) => {
              const next = new Set(prev);
              next.delete(deleteTarget.id);
              return next;
            });
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
