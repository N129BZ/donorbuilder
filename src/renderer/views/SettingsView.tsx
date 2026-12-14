import React, { useState } from 'react';
import {
  Building2,
  Save,
  Database,
  HardDriveDownload,
  FileJson,
  FileText,
  Lock,
  ArrowLeft,
  ImagePlus,
  HeartHandshake,
} from 'lucide-react';
import type { AppView, OrgSettings } from '../../shared/types';
import { api, type AppInfo } from '../api';
import { inputCls, labelCls } from '../components/ui';

export const SettingsView: React.FC<{
  org: OrgSettings;
  appInfo: AppInfo | null;
  onSaveOrg: (updated: Partial<OrgSettings>) => Promise<void>;
  onBackupDb: () => Promise<void>;
  onExportJsonArchive: () => Promise<void>;
  onNavigate: (view: AppView) => void;
  onBackToAdmin?: () => void;
}> = ({
  org,
  appInfo,
  onSaveOrg,
  onBackupDb,
  onExportJsonArchive,
  onNavigate,
  onBackToAdmin,
}) => {
    const [form, setForm] = useState<OrgSettings>(org);
    const [incrementInput, setIncrementInput] = useState<string>(
      String(org.gift_amount_increment ?? 1)
    );
    const headerTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
    const thankYouTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
    const personalThankYouTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
    const taxBodyTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
    const personalTaxBodyTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
    const taxFooterTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);

    const autoResizeTextarea = (el: HTMLTextAreaElement | null) => {
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };

    React.useEffect(() => {
      setForm(org);
      setIncrementInput(String(org.gift_amount_increment ?? 1));
    }, [org]);

    React.useEffect(() => {
      autoResizeTextarea(headerTextareaRef.current);
    }, [form.document_header_template]);

    React.useEffect(() => {
      autoResizeTextarea(thankYouTextareaRef.current);
    }, [form.thank_you_template]);

    React.useEffect(() => {
      autoResizeTextarea(personalThankYouTextareaRef.current);
    }, [form.personal_delivery_thank_you_template]);

    React.useEffect(() => {
      autoResizeTextarea(taxBodyTextareaRef.current);
    }, [form.tax_statement_body_template]);

    React.useEffect(() => {
      autoResizeTextarea(personalTaxBodyTextareaRef.current);
    }, [form.personal_delivery_tax_statement_body_template]);

    React.useEffect(() => {
      autoResizeTextarea(taxFooterTextareaRef.current);
    }, [form.tax_statement_footer_template]);

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      const { table_header_theme: _perUserHeaderTheme, ...orgOnlyFields } = form;
      await onSaveOrg(orgOnlyFields);
    };

    const mergePlaceholders = [
      '{{salutation}}',
      '{{donor_name}}',
      '{{amount}}',
      '{{tax_deductible_amount}}',
      '{{donation_date}}',
      '{{fund_name}}',
      '{{receipt_number}}',
      '{{tribute_note}}',
      '{{tax_statement}}',
      '{{org_name}}',
      '{{ein}}',
      '{{signatory_name}}',
      '{{signatory_title}}',
    ];

    return (
      <div className="space-y-6 max-w-5xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-emerald-600" />
              Organization &amp; Tax Receipt Settings
            </h1>
            <p className="text-sm text-slate-500">
              Configure your non-profit identity, return mailing address, and IRS 501(c)(3) acknowledgment letter templates
            </p>
          </div>
          {onBackToAdmin && (
            <button
              type="button"
              onClick={onBackToAdmin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Administrator Console
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2.5">
              Non-Profit Organization Profile &amp; Return Mailing Address
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className={labelCls}>Organization Legal / Display Name *</label>
                <input
                  required
                  className={inputCls}
                  value={form.org_name}
                  onChange={(e) => setForm({ ...form, org_name: e.target.value })}
                  placeholder="Enter your non-profit organization name"
                />
              </div>
              <div>
                <label className={labelCls}>EIN / Tax ID Number</label>
                <input
                  className={inputCls}
                  value={form.ein}
                  onChange={(e) => setForm({ ...form, ein: e.target.value })}
                  placeholder="XX-XXXXXXX"
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Mission Tagline</label>
              <input
                className={inputCls}
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Street Address Line 1</label>
                <input
                  className={inputCls}
                  value={form.address_line1}
                  onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>Address Line 2 (Suite / PO Box)</label>
                <input
                  className={inputCls}
                  value={form.address_line2}
                  onChange={(e) => setForm({ ...form, address_line2: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className={labelCls}>City</label>
                <input
                  className={inputCls}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>State / Province</label>
                <input
                  className={inputCls}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>ZIP / Postal Code</label>
                <input
                  className={inputCls}
                  value={form.postal_code}
                  onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>Country</label>
                <input
                  className={inputCls}
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className={labelCls}>Phone</label>
                <input
                  className={inputCls}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>Email</label>
                <input
                  className={inputCls}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>Website</label>
                <input
                  className={inputCls}
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Donation Entry Gift Amount Increment */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2.5">
                <HeartHandshake className="w-4 h-4 text-emerald-600" />
                Donation Entry — Gift Amount Arrow Increment
              </h2>
              <p className="text-xs text-slate-500 mt-2">
                Set the dollar increment added or subtracted each time the up/down arrows (or keyboard Up/Down keys) are used in the Donation Record&apos;s <strong>Gift Amount</strong> box. Any exact amount (including cents, such as <code className="font-mono font-semibold text-slate-700">22.95</code>) can still be hand-entered at any time.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-48">
                <label htmlFor="gift-amount-increment" className={labelCls}>
                  Increment Value ({form.currency_symbol || '$'})
                </label>
                <input
                  id="gift-amount-increment"
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  className={inputCls}
                  value={incrementInput}
                  onBlur={() => {
                    const raw = parseFloat(incrementInput);
                    const valid = Number.isFinite(raw) && raw > 0 ? raw : 1;
                    setIncrementInput(String(valid));
                    setForm((prev) => ({ ...prev, gift_amount_increment: valid }));
                  }}
                  onChange={(e) => {
                    const text = e.target.value;
                    setIncrementInput(text);
                    const raw = parseFloat(text);
                    if (Number.isFinite(raw) && raw > 0) {
                      setForm({ ...form, gift_amount_increment: raw });
                    }
                  }}
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-500">
                  Quick Presets
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[1, 5, 10, 25, 50, 100].map((preset) => {
                    const active = (form.gift_amount_increment ?? 1) === preset;
                    const sym = form.currency_symbol || '$';
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setIncrementInput(String(preset));
                          setForm({ ...form, gift_amount_increment: preset });
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {sym}
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Thank-You Letter & Tax Receipt Template */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <FileText className="w-4 h-4 text-emerald-600" />
              Thank-You Letter &amp; IRS Tax Acknowledgment Template
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className={labelCls}>Default Letter Signer Name</label>
                <input
                  className={inputCls}
                  value={form.signatory_name}
                  onChange={(e) => setForm({ ...form, signatory_name: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>Signer Title</label>
                <input
                  className={inputCls}
                  value={form.signatory_title}
                  onChange={(e) => setForm({ ...form, signatory_title: e.target.value })}
                />
              </div>
              <div>
                <label className={labelCls}>Currency Symbol</label>
                <input
                  className={inputCls}
                  value={form.currency_symbol}
                  onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Thank-You Letterhead Logo &amp; Positioning
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Customize the logo image and its position on printed/PDF thank-you letters.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.thank_you_logo_enabled !== false}
                    onChange={(e) =>
                      setForm({ ...form, thank_you_logo_enabled: e.target.checked })
                    }
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Show Logo on Thank-You Letters
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className={labelCls}>Logo Image Path / URL</label>
                  <div className="flex gap-2">
                    <input
                      className={inputCls}
                      value={form.thank_you_logo_url}
                      onChange={(e) => setForm({ ...form, thank_you_logo_url: e.target.value })}
                      placeholder="./images/donorbuilder-icon.svg"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.importLogoImage();
                        if (!res.canceled && res.logoUrl) {
                          setForm({ ...form, thank_you_logo_url: res.logoUrl });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-medium text-emerald-800 hover:bg-emerald-100 shrink-0"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      Import Image...
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, thank_you_logo_url: './images/donorbuilder-icon.svg' })
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      Use Default
                    </button>
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Alignment</label>
                  <select
                    className={inputCls}
                    value={form.thank_you_logo_position || 'top-left'}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        thank_you_logo_position: e.target.value as OrgSettings['thank_you_logo_position'],
                      })
                    }
                  >
                    <option value="top-left">Top Left</option>
                    <option value="top-center">Top Center</option>
                    <option value="top-right">Top Right</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>
                    Logo Height ({form.thank_you_logo_height || 56}px)
                  </label>
                  <input
                    type="range"
                    min={28}
                    max={120}
                    step={2}
                    value={form.thank_you_logo_height || 56}
                    onChange={(e) =>
                      setForm({ ...form, thank_you_logo_height: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-600 mt-1"
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    Horizontal Offset ({form.thank_you_logo_offset_x || 0}px)
                  </label>
                  <input
                    type="range"
                    min={-120}
                    max={120}
                    step={2}
                    value={form.thank_you_logo_offset_x || 0}
                    onChange={(e) =>
                      setForm({ ...form, thank_you_logo_offset_x: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-600 mt-1"
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    Vertical Offset ({form.thank_you_logo_offset_y || 0}px)
                  </label>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    step={2}
                    value={form.thank_you_logo_offset_y || 0}
                    onChange={(e) =>
                      setForm({ ...form, thank_you_logo_offset_y: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-600 mt-1"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.thank_you_signature_enabled)}
                    onChange={(e) =>
                      setForm({ ...form, thank_you_signature_enabled: e.target.checked })
                    }
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Insert Script Signature Line Above Signer Line
                </label>

                {form.thank_you_signature_enabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className={labelCls}>Signature Script Font</label>
                      <select
                        className={inputCls}
                        value={form.thank_you_signature_font || 'Great Vibes'}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            thank_you_signature_font: e.target
                              .value as OrgSettings['thank_you_signature_font'],
                          })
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
                      <label htmlFor="thank-you-signature-size" className={labelCls}>
                        Signature Script Font Size
                      </label>
                      <select
                        id="thank-you-signature-size"
                        value={form.thank_you_signature_size || 32}
                        onChange={(e) =>
                          setForm({ ...form, thank_you_signature_size: Number(e.target.value) })
                        }
                        className={inputCls}
                      >
                        {[20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 44, 48, 52, 56].map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}px
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Signature Script Text (Optional)</label>
                      <input
                        className={inputCls}
                        value={form.thank_you_signature_text || ''}
                        onChange={(e) =>
                          setForm({ ...form, thank_you_signature_text: e.target.value })
                        }
                        placeholder={form.signatory_name || 'Defaults to Signatory Name'}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Signature Script Font Color</label>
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
                            onClick={() =>
                              setForm({ ...form, thank_you_signature_color: swatch.hex })
                            }
                            style={{ backgroundColor: swatch.hex }}
                            className={`w-6 h-6 rounded-full border-2 transition ${
                              (form.thank_you_signature_color || '#1e3a8a').toLowerCase() ===
                              swatch.hex
                                ? 'border-emerald-500 scale-110'
                                : 'border-white shadow-xs'
                            }`}
                          />
                        ))}
                        <input
                          type="color"
                          value={form.thank_you_signature_color || '#1e3a8a'}
                          onChange={(e) =>
                            setForm({ ...form, thank_you_signature_color: e.target.value })
                          }
                          className="w-7 h-7 p-0 border border-slate-300 rounded cursor-pointer bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-1">
                <label className={`${labelCls} mb-0`}>
                  Shared Document Header Template (Thank-You Letters &amp; Year-End Statements)
                </label>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="document-header-font-size"
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                    >
                      Font Size
                    </label>
                    <select
                      id="document-header-font-size"
                      value={form.document_header_font_size ?? 12}
                      onChange={(e) =>
                        setForm({ ...form, document_header_font_size: Number(e.target.value) })
                      }
                      className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {[8, 9, 10, 11, 12, 13, 14, 15, 16, 18].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}px
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="document-top-margin-in"
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                    >
                      Top Margin
                    </label>
                    <input
                      id="document-top-margin-in"
                      type="number"
                      min={0}
                      max={4}
                      step={0.05}
                      value={form.document_top_margin_in ?? 0.75}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setForm({
                          ...form,
                          document_top_margin_in: Number.isFinite(val)
                            ? Math.max(0, Math.min(4, val))
                            : 0,
                        });
                      }}
                      className="w-20 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400">in</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  '{{org_name}}',
                  '{{tagline}}',
                  '{{address_line1}}',
                  '{{address_line2}}',
                  '{{city_state_zip}}',
                  '{{phone}}',
                  '{{email}}',
                  '{{website}}',
                  '{{ein}}',
                ].map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        document_header_template: `${form.document_header_template || ''} ${ph}`,
                      })
                    }
                    className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 rounded border border-slate-200"
                    title="Click to append placeholder"
                  >
                    {ph}
                  </button>
                ))}
              </div>
              <textarea
                ref={headerTextareaRef}
                rows={4}
                className={`${inputCls} font-mono text-xs leading-relaxed overflow-hidden resize-none`}
                value={
                  form.document_header_template ??
                  '{{address_line1}}\n{{city_state_zip}}\n{{phone}}\nEIN: {{ein}}'
                }
                onChange={(e) => setForm({ ...form, document_header_template: e.target.value })}
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-1">
                <label className={`${labelCls} mb-0`}>Thank-You Letter Body Template</label>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="thank-you-body-font-size"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                  >
                    Font Size
                  </label>
                  <select
                    id="thank-you-body-font-size"
                    value={form.thank_you_body_font_size ?? 14}
                    onChange={(e) =>
                      setForm({ ...form, thank_you_body_font_size: Number(e.target.value) })
                    }
                    className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {[8, 9, 10, 11, 12, 13, 14, 15, 16, 18].map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}px
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {mergePlaceholders.map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() =>
                      setForm({ ...form, thank_you_template: `${form.thank_you_template} ${ph}` })
                    }
                    className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 rounded border border-slate-200"
                    title="Click to append placeholder"
                  >
                    {ph}
                  </button>
                ))}
              </div>
              <textarea
                ref={thankYouTextareaRef}
                rows={4}
                className={`${inputCls} font-mono text-xs leading-relaxed overflow-hidden resize-none`}
                value={form.thank_you_template}
                onChange={(e) => setForm({ ...form, thank_you_template: e.target.value })}
              />
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2">
              <div>
                <label className={`${labelCls} mb-0`}>
                  Personal Delivery Thank-You Template
                </label>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Used when <strong>Personal Delivery?</strong> is checked on a donation. Name/address block, salutation, and script signature are left blank so they can be hand-written by the Board President.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {mergePlaceholders
                  .filter((ph) => ph !== '{{salutation}}' && ph !== '{{donor_name}}')
                  .map((ph) => (
                    <button
                      key={ph}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          personal_delivery_thank_you_template: `${
                            form.personal_delivery_thank_you_template ??
                            'On behalf of {{org_name}}, thank you sincerely for your generous gift of {{amount}} received on {{donation_date}} in support of our {{fund_name}}.{{tribute_note}}\n\nYour partnership directly sustains our mission and makes a lasting impact in our community.\n\n{{tax_statement}}'
                          } ${ph}`,
                        })
                      }
                      className="px-2 py-0.5 text-[11px] font-mono bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 rounded border border-slate-200"
                      title="Click to append placeholder"
                    >
                      {ph}
                    </button>
                  ))}
              </div>
              <textarea
                ref={personalThankYouTextareaRef}
                rows={4}
                className={`${inputCls} font-mono text-xs leading-relaxed overflow-hidden resize-none bg-white`}
                value={
                  form.personal_delivery_thank_you_template ??
                  'On behalf of {{org_name}}, thank you sincerely for your generous gift of {{amount}} received on {{donation_date}} in support of our {{fund_name}}.{{tribute_note}}\n\nYour partnership directly sustains our mission and makes a lasting impact in our community.\n\n{{tax_statement}}'
                }
                onChange={(e) =>
                  setForm({ ...form, personal_delivery_thank_you_template: e.target.value })
                }
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-1">
                <label className={`${labelCls} mb-0`}>Year-End Tax Statement Body Template</label>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="tax-statement-body-font-size"
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                    >
                      Body Font Size
                    </label>
                    <select
                      id="tax-statement-body-font-size"
                      value={form.tax_statement_body_font_size ?? 14}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          tax_statement_body_font_size: Number(e.target.value),
                        })
                      }
                      className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {[8, 9, 10, 11, 12, 13, 14, 15, 16, 18].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}px
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="tax-statement-table-header-font-size"
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                    >
                      Column Header Font Size
                    </label>
                    <select
                      id="tax-statement-table-header-font-size"
                      value={form.tax_statement_table_header_font_size ?? 10}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          tax_statement_table_header_font_size: Number(e.target.value),
                        })
                      }
                      className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {[8, 9, 10, 11, 12, 13, 14].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}px
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="tax-statement-table-font-size"
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                    >
                      Donations Table Font Size
                    </label>
                    <select
                      id="tax-statement-table-font-size"
                      value={form.tax_statement_table_font_size ?? 10}
                      onChange={(e) =>
                        setForm({ ...form, tax_statement_table_font_size: Number(e.target.value) })
                      }
                      className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {[8, 9, 10, 11, 12, 13, 14].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}px
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  '{{salutation}}',
                  '{{donor_name}}',
                  '{{org_name}}',
                  '{{year}}',
                  '{{ein}}',
                  '{{donations_table}}',
                  '{{tax_statement}}',
                ].map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        tax_statement_body_template: `${form.tax_statement_body_template || ''} ${ph}`,
                      })
                    }
                    className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 rounded border border-slate-200"
                    title="Click to append placeholder"
                  >
                    {ph}
                  </button>
                ))}
              </div>
              <textarea
                ref={taxBodyTextareaRef}
                rows={4}
                className={`${inputCls} font-mono text-xs leading-relaxed overflow-hidden resize-none`}
                value={
                  form.tax_statement_body_template ??
                  'Dear {{salutation}}, thank you for your generous support of {{org_name}} during {{year}}. Below is your official itemized annual contribution record for tax filing purposes.\n\n{{donations_table}}'
                }
                onChange={(e) =>
                  setForm({ ...form, tax_statement_body_template: e.target.value })
                }
              />
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2">
              <div>
                <label className={`${labelCls} mb-0`}>
                  Personal Delivery Year-End Tax Statement Template
                </label>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Used for annual tax statements of Personal Delivery / coded anonymous donors. Top name/address lines, salutation, and script signature are omitted for handwritten completion.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  '{{org_name}}',
                  '{{year}}',
                  '{{ein}}',
                  '{{donations_table}}',
                  '{{tax_statement}}',
                ].map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        personal_delivery_tax_statement_body_template: `${
                          form.personal_delivery_tax_statement_body_template ??
                          'Thank you for your generous support of {{org_name}} during {{year}}. Below is your official itemized annual contribution record for tax filing purposes.\n\n{{donations_table}}'
                        } ${ph}`,
                      })
                    }
                    className="px-2 py-0.5 text-[11px] font-mono bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 rounded border border-slate-200"
                    title="Click to append placeholder"
                  >
                    {ph}
                  </button>
                ))}
              </div>
              <textarea
                ref={personalTaxBodyTextareaRef}
                rows={4}
                className={`${inputCls} font-mono text-xs leading-relaxed overflow-hidden resize-none bg-white`}
                value={
                  form.personal_delivery_tax_statement_body_template ??
                  'Thank you for your generous support of {{org_name}} during {{year}}. Below is your official itemized annual contribution record for tax filing purposes.\n\n{{donations_table}}'
                }
                onChange={(e) =>
                  setForm({
                    ...form,
                    personal_delivery_tax_statement_body_template: e.target.value,
                  })
                }
              />
            </div>

            <div>
              <label className={labelCls}>Standard Tax-Exempt Compliance Statement</label>
              <textarea
                rows={2}
                className={inputCls}
                value={form.tax_statement_boilerplate}
                onChange={(e) => setForm({ ...form, tax_statement_boilerplate: e.target.value })}
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-1">
                <label className={`${labelCls} mb-0`}>
                  Shared Document Footer Template (Thank-You Letters &amp; Year-End Statements)
                </label>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="document-footer-font-size"
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                    >
                      Font Size
                    </label>
                    <select
                      id="document-footer-font-size"
                      value={form.document_footer_font_size ?? 12}
                      onChange={(e) =>
                        setForm({ ...form, document_footer_font_size: Number(e.target.value) })
                      }
                      className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {[8, 9, 10, 11, 12, 13, 14, 15, 16, 18].map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}px
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="document-bottom-margin-in"
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                    >
                      Bottom Margin
                    </label>
                    <input
                      id="document-bottom-margin-in"
                      type="number"
                      min={0}
                      max={4}
                      step={0.05}
                      value={form.document_bottom_margin_in ?? 0.75}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setForm({
                          ...form,
                          document_bottom_margin_in: Number.isFinite(val)
                            ? Math.max(0, Math.min(4, val))
                            : 0,
                        });
                      }}
                      className="w-20 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400">in</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  '{{year}}',
                  '{{signature}}',
                  '{{signatory_name}}',
                  '{{signatory_title}}',
                  '{{org_name}}',
                  '{{ein}}',
                ].map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        tax_statement_footer_template: `${form.tax_statement_footer_template || ''} ${ph}`,
                      })
                    }
                    className="px-2 py-0.5 text-[11px] font-mono bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 rounded border border-slate-200"
                    title="Click to append placeholder"
                  >
                    {ph}
                  </button>
                ))}
              </div>
              <textarea
                ref={taxFooterTextareaRef}
                rows={4}
                className={`${inputCls} font-mono text-xs leading-relaxed overflow-hidden resize-none`}
                value={
                  form.tax_statement_footer_template ??
                  'With sincere thanks for your support in {{year}},\n\n{{signature}}\n{{signatory_name}}\n{{signatory_title}}\n{{org_name}}'
                }
                onChange={(e) =>
                  setForm({ ...form, tax_statement_footer_template: e.target.value })
                }
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 shadow-xs"
              >
                <Save className="w-4 h-4" />
                Save Organization Settings
              </button>
            </div>
          </div>
        </form>

        {/* Safe Database Backups + Link to Restricted Admin Console */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Database className="w-4 h-4 text-indigo-600" />
            Local SQLite Backups
          </h2>
          {appInfo && (
            <div className="bg-slate-50 rounded-lg p-3.5 border border-slate-200 text-xs text-slate-600 space-y-1">
              <div>
                <span className="font-semibold text-slate-800">Active Database File:</span>{' '}
                <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">
                  {appInfo.dbPath}
                </code>
              </div>
              <div>
                <span className="font-semibold text-slate-800">Self-Contained Runtime:</span>{' '}
                DonorBuilder v{appInfo.version} • Electron {appInfo.electronVersion} • Chromium{' '}
                {appInfo.chromeVersion} • Node {appInfo.nodeVersion} ({appInfo.platform}/
                {appInfo.arch})
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onBackupDb}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                <HardDriveDownload className="w-4 h-4" />
                Save SQLite Backup (.sqlite)
              </button>
              <button
                type="button"
                onClick={onExportJsonArchive}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                <FileJson className="w-4 h-4" />
                Export Full JSON Archive (.json)
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              Admin Console (Reset / Restore)...
            </button>
          </div>
        </div>
      </div>
    );
  };
