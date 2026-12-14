import React, { useEffect, useState } from 'react';
import {
  FileBarChart2,
  Printer,
  FileDown,
  Download,
  Calendar,
} from 'lucide-react';
import type {
  AnnualTaxStatement,
  Donor,
  OrgSettings,
  ReportsBundle,
} from '../../shared/types';
import {
  formatCurrency,
  formatDateDisplay,
  isUnvaluedInKindDonation,
  toCsvString,
} from '../../shared/formatters';
import { api } from '../api';
import { LetterDocumentLayout } from '../components/LetterDocumentLayout';
import { getTableHeaderClass, GrantStatusBadge, inputCls, labelCls, SortIndicator } from '../components/ui';

type ReportTab =
  | 'financial'
  | 'in-kind'
  | 'top-donors'
  | 'lybunt'
  | 'sybunt'
  | 'grants'
  | 'tax-statements';

export const ReportsView: React.FC<{
  donors: Donor[];
  org: OrgSettings;
  isAdmin?: boolean;
  onExportPdf: (filename: string) => Promise<void>;
  onPrint: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ donors, org, isAdmin = false, onExportPdf, onPrint, onNotify }) => {
  const currentYear = new Date().getFullYear();
  const [activeTab, setActiveTab] = useState<ReportTab>('financial');
  const [startDate, setStartDate] = useState(`${currentYear}-01-01`);
  const [endDate, setEndDate] = useState(`${currentYear}-12-31`);
  const [taxYear, setTaxYear] = useState(currentYear);
  const [taxDonorId, setTaxDonorId] = useState<string>('all');

  const [bundle, setBundle] = useState<ReportsBundle | null>(null);
  const [taxStatements, setTaxStatements] = useState<AnnualTaxStatement[]>([]);
  const [loading, setLoading] = useState(false);
  const [tableSort, setTableSort] = useState<Record<string, { key: string; dir: 'asc' | 'desc' }>>({});

  const toggleTableSort = (tableId: string, key: string, defaultDir: 'asc' | 'desc' = 'asc') => {
    setTableSort((prev) => {
      const curr = prev[tableId];
      if (curr && curr.key === key) {
        return { ...prev, [tableId]: { key, dir: curr.dir === 'asc' ? 'desc' : 'asc' } };
      }
      return { ...prev, [tableId]: { key, dir: defaultDir } };
    });
  };

  const sortRows = <T,>(
    tableId: string,
    rows: T[],
    accessors: Record<string, (row: T) => string | number>
  ): T[] => {
    const cfg = tableSort[tableId];
    if (!cfg || !accessors[cfg.key]) return rows;
    const getVal = accessors[cfg.key];
    return [...rows].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va ?? '').localeCompare(String(vb ?? ''));
      return cfg.dir === 'asc' ? cmp : -cmp;
    });
  };

  const renderSortTh = (
    tableId: string,
    key: string,
    label: string,
    align: 'left' | 'center' | 'right' = 'left',
    defaultDir: 'asc' | 'desc' = 'asc'
  ) => {
    const cfg = tableSort[tableId];
    const active = cfg?.key === key;
    const alignCls =
      align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
    const flexAlign =
      align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : '';
    return (
      <th className={`px-3 py-2 ${alignCls}`}>
        <button
          type="button"
          onClick={() => toggleTableSort(tableId, key, defaultDir)}
          className={`inline-flex items-center ${flexAlign} hover:opacity-80 cursor-pointer select-none uppercase`}
        >
          {label}
          <SortIndicator active={active} dir={cfg?.dir || defaultDir} />
        </button>
      </th>
    );
  };

  const sym = org.currency_symbol || '$';

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.getReportsBundle(startDate, endDate, Number(endDate.slice(0, 4)) || currentYear),
      api.getAnnualTaxStatements(
        taxYear,
        taxDonorId === 'all' ? undefined : Number(taxDonorId)
      ),
    ])
      .then(([b, stmts]) => {
        if (active) {
          setBundle(b);
          setTaxStatements(stmts);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [startDate, endDate, taxYear, taxDonorId, donors.length]);

  const applyPreset = (preset: 'ytd' | 'prior-year' | 'all-time') => {
    if (preset === 'ytd') {
      setStartDate(`${currentYear}-01-01`);
      setEndDate(`${currentYear}-12-31`);
    } else if (preset === 'prior-year') {
      setStartDate(`${currentYear - 1}-01-01`);
      setEndDate(`${currentYear - 1}-12-31`);
    } else {
      setStartDate('2000-01-01');
      setEndDate(`${currentYear + 1}-12-31`);
    }
  };

  const handleExportActiveCsv = async () => {
    if (!bundle) return;
    let filename = `DonorBuilder-Report-${activeTab}.csv`;
    let csv = '';

    if (activeTab === 'financial') {
      filename = `Donations-Summary-${startDate}-to-${endDate}.csv`;
      csv = toCsvString(
        [
          'Receipt #',
          'Date',
          'Donor',
          'Fund',
          'Campaign',
          'Payment Method',
          'Reference',
          'Amount',
          'Tax Deductible',
          'Thank-You Status',
        ],
        bundle.donationsInPeriod.map((d) => [
          d.receipt_number,
          d.donation_date,
          d.donor_display_name,
          d.fund_name,
          d.campaign_name,
          d.payment_method,
          d.reference_number,
          d.amount,
          d.tax_deductible_amount,
          d.thank_you_status,
        ])
      );
    } else if (activeTab === 'in-kind') {
      filename = `In-Kind-Giving-${startDate}-to-${endDate}.csv`;
      csv = toCsvString(
        [
          'Receipt #',
          'Date',
          'Donor',
          'Fund',
          'Item / Service Description',
          'Estimated Value',
          'Thank-You Status',
        ],
        (bundle.inKindDonationsInPeriod || []).map((d) => [
          d.receipt_number,
          d.donation_date,
          d.donor_display_name,
          d.fund_name,
          d.in_kind_description,
          isUnvaluedInKindDonation(d) ? 'Unvalued' : d.amount,
          d.thank_you_status,
        ])
      );
    } else if (activeTab === 'top-donors') {
      filename = `Top-Donors-${startDate}-to-${endDate}.csv`;
      csv = toCsvString(
        [
          'Donor',
          'Type',
          'Tier',
          'Email',
          'Phone',
          'Period Gifts',
          'Period Total',
          'Lifetime Total',
          'Last Gift Date',
        ],
        bundle.topDonorsInPeriod.map((d) => [
          d.display_name,
          d.donor_type,
          d.donor_tier,
          d.email,
          d.phone,
          d.period_count,
          d.period_total,
          d.lifetime_total,
          d.last_gift_date,
        ])
      );
    } else if (activeTab === 'lybunt') {
      filename = `LYBUNT-Retention-${endDate.slice(0, 4)}.csv`;
      csv = toCsvString(
        [
          'Donor',
          'Tier',
          'Email',
          'Phone',
          'City',
          'State',
          'Prior Year Total',
          'Lifetime Total',
          'Last Gift Date',
        ],
        bundle.lybuntDonors.map((d) => [
          d.display_name,
          d.donor_tier,
          d.email,
          d.phone,
          d.city,
          d.state,
          d.prior_year_total,
          d.lifetime_total,
          d.last_donation_date,
        ])
      );
    } else if (activeTab === 'sybunt') {
      filename = `SYBUNT-Retention-${endDate.slice(0, 4)}.csv`;
      csv = toCsvString(
        [
          'Donor',
          'Tier',
          'Email',
          'Phone',
          'City',
          'State',
          'Lifetime Total',
          'Last Gift Date',
        ],
        bundle.sybuntDonors.map((d) => [
          d.display_name,
          d.donor_tier,
          d.email,
          d.phone,
          d.city,
          d.state,
          d.lifetime_total,
          d.last_donation_date,
        ])
      );
    } else if (activeTab === 'grants') {
      filename = `Grants-Status-Report-${endDate.slice(0, 4)}.csv`;
      csv = toCsvString(
        ['Grant Status', 'Applications Count', 'Total Requested', 'Total Awarded', 'Total Received'],
        bundle.grantsByStatus.map((g) => [
          g.status,
          g.count,
          g.requested,
          g.awarded,
          g.received,
        ])
      );
    } else {
      filename = `Annual-Tax-Statements-${taxYear}.csv`;
      csv = toCsvString(
        ['Tax Year', 'Donor', 'Email', 'Gifts Count', 'Total Contributed', 'Total Tax Deductible'],
        taxStatements.map((s) => [
          s.year,
          s.donor.display_name,
          s.donor.email,
          s.donations.length,
          s.totalAmount,
          s.totalTaxDeductible,
        ])
      );
    }

    const res = await api.saveCsvFile(filename, csv);
    if (!res.canceled && res.filePath) {
      onNotify('success', `Saved CSV report to ${res.filePath}`);
    }
  };

  const periodDonationsTotal =
    bundle?.donationsInPeriod.reduce((acc, d) => acc + d.amount, 0) || 0;
  const periodGrantPaymentsTotal =
    bundle?.grantPaymentsInPeriod.reduce((acc, g) => acc + g.amount, 0) || 0;

  return (
    <div className="space-y-5">
      {/* Screen Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileBarChart2 className="w-5 h-5 text-emerald-600" />
            Reports &amp; Annual Tax Statements
          </h1>
          <p className="text-sm text-slate-500">
            Generate financial giving summaries, donor retention (LYBUNT/SYBUNT), grant pipeline reports, and IRS year-end statements
          </p>
        </div>
      </div>

      {/* Report Selector Tabs & Date Range */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-4">
        <div className="w-full">
          <div className="text-base font-semibold text-slate-700 mb-2 text-center">
            Report Types
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {[
              { id: 'financial', label: 'Financial & Fund Summary' },
              { id: 'top-donors', label: 'Top Donors Ranking' },
              { id: 'lybunt', label: 'LYBUNT Retention' },
              { id: 'sybunt', label: 'SYBUNT Retention' },
              { id: 'grants', label: 'Grants & Disbursements' },
              { id: 'in-kind', label: 'In-Kind Giving' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as ReportTab)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition shadow-xs ${activeTab === t.id
                    ? 'bg-emerald-700 text-white ring-2 ring-emerald-300'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex justify-center mt-2">
            <button
              type="button"
              onClick={() => setActiveTab('tax-statements')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition shadow-xs ${activeTab === 'tax-statements'
                  ? 'bg-emerald-700 text-white ring-2 ring-emerald-300'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}
            >
              Year-End Tax Statements
            </button>
          </div>
        </div>

        {activeTab === 'tax-statements' ? (
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className={labelCls}>Tax Statement Calendar Year</label>
              <select
                className={inputCls}
                value={taxYear}
                onChange={(e) => setTaxYear(Number(e.target.value))}
              >
                {[currentYear, currentYear - 1, currentYear - 2, currentYear - 3].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} Tax Year
                  </option>
                ))}
              </select>
            </div>
            <div className="w-72">
              <label className={labelCls}>Filter Specific Donor</label>
              <select
                className={inputCls}
                value={taxDonorId}
                onChange={(e) => setTaxDonorId(e.target.value)}
              >
                <option value="all">All Donors with {taxYear} Contributions</option>
                {donors.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.display_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className={labelCls}>Start Date</label>
              <input
                type="date"
                className={inputCls}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>End Date</label>
              <input
                type="date"
                className={inputCls}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset('ytd')}
                className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
              >
                <Calendar className="w-3.5 h-3.5 inline mr-1" />
                This Year ({currentYear})
              </button>
              <button
                type="button"
                onClick={() => applyPreset('prior-year')}
                className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
              >
                Last Year ({currentYear - 1})
              </button>
              <button
                type="button"
                onClick={() => applyPreset('all-time')}
                className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
              >
                All Time
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="no-print flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onPrint}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
        >
          <Printer className="w-4 h-4" />
          Print Report
        </button>
        <button
          type="button"
          onClick={() => {
            const selectedDonor =
              activeTab === 'tax-statements' && taxDonorId !== 'all'
                ? donors.find((d) => String(d.id) === taxDonorId)
                : undefined;
            const reportNames: Record<ReportTab, string> = {
              financial: 'Financial & Fund Summary Report',
              'top-donors': 'Top Donors Ranking Report',
              lybunt: 'LYBUNT Retention Report',
              sybunt: 'SYBUNT Retention Report',
              grants: 'Grants & Disbursements Report',
              'in-kind': 'In-Kind Giving Report',
              'tax-statements': selectedDonor
                ? `${taxYear} Year-End Tax Statement - ${selectedDonor.display_name}`
                : `${taxYear} Year-End Tax Statements`,
            };
            onExportPdf(`${reportNames[activeTab]}.pdf`);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <FileDown className="w-4 h-4" />
          Save Report PDF
        </button>
        <button
          type="button"
          disabled={!isAdmin}
          onClick={handleExportActiveCsv}
          title={isAdmin ? 'Export CSV' : 'Administrator privileges required to export data'}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {loading && <div className="text-xs text-slate-500">Refreshing report data...</div>}

      {/* PRINTABLE REPORT SHEET */}
      {activeTab !== 'tax-statements' && bundle && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-7 shadow-xs space-y-6">
          {/* Formal Report Header */}
          <div className="border-b-2 border-slate-900 pb-4 flex flex-wrap justify-between items-start gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{org.org_name}</h2>
              <p className="text-xs text-slate-600 font-semibold uppercase tracking-wider mt-0.5">
                {activeTab === 'financial' && 'Financial Giving & Fund Performance Report'}
                {activeTab === 'in-kind' && 'In-Kind Giving Report'}
                {activeTab === 'top-donors' && 'Donor Giving & Major Supporters Report'}
                {activeTab === 'lybunt' &&
                  `LYBUNT Donor Retention Report (Ref Year ${endDate.slice(0, 4)})`}
                {activeTab === 'sybunt' &&
                  `SYBUNT Donor Retention Report (Ref Year ${endDate.slice(0, 4)})`}
                {activeTab === 'grants' && 'Grant Pipeline, Awards & Disbursements Report'}
              </p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <div>
                Period: {formatDateDisplay(startDate)} – {formatDateDisplay(endDate)}
              </div>
              <div>EIN: {org.ein || 'On File'}</div>
            </div>
          </div>

          {activeTab === 'financial' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                  <span className="text-xs text-slate-500 uppercase font-semibold">
                    Donations in Period ({bundle.donationsInPeriod.length})
                  </span>
                  <p className="text-xl font-bold text-emerald-800 mt-1">
                    {formatCurrency(periodDonationsTotal, sym)}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                  <span className="text-xs text-slate-500 uppercase font-semibold">
                    Grant Payments Received ({bundle.grantPaymentsInPeriod.length})
                  </span>
                  <p className="text-xl font-bold text-indigo-800 mt-1">
                    {formatCurrency(periodGrantPaymentsTotal, sym)}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                  <span className="text-xs text-slate-500 uppercase font-semibold">
                    Combined Total Inflow
                  </span>
                  <p className="text-xl font-bold text-slate-900 mt-1">
                    {formatCurrency(periodDonationsTotal + periodGrantPaymentsTotal, sym)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-bold uppercase text-slate-700 mb-2">
                    Breakdown by Fund / Designation
                  </h3>
                  <div className="max-h-[320px] overflow-auto border border-slate-200 rounded-lg print:max-h-none print:overflow-visible">
                  <table className="w-full text-xs">
                    <thead className={getTableHeaderClass(org.table_header_theme, true)}>
                      <tr>
                        {renderSortTh('funds', 'name', 'Fund')}
                        {renderSortTh('funds', 'count', 'Gifts', 'center', 'desc')}
                        {renderSortTh('funds', 'total', 'Total', 'right', 'desc')}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortRows('funds', bundle.donationsByFund, {
                        name: (r) => r.fund_name,
                        count: (r) => r.count,
                        total: (r) => r.total,
                      }).map((f) => (
                        <tr key={f.fund_name}>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {f.fund_name}{' '}
                            {f.is_restricted && (
                              <span className="text-[10px] text-amber-700">(Restricted)</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">{f.count}</td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {formatCurrency(f.total, sym)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase text-slate-700 mb-2">
                    Breakdown by Payment Method
                  </h3>
                  <div className="max-h-[320px] overflow-auto border border-slate-200 rounded-lg print:max-h-none print:overflow-visible">
                  <table className="w-full text-xs">
                    <thead className={getTableHeaderClass(org.table_header_theme, true)}>
                      <tr>
                        {renderSortTh('methods', 'method', 'Payment Method')}
                        {renderSortTh('methods', 'count', 'Count', 'center', 'desc')}
                        {renderSortTh('methods', 'total', 'Total', 'right', 'desc')}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortRows('methods', bundle.donationsByPaymentMethod, {
                        method: (r) => r.method,
                        count: (r) => r.count,
                        total: (r) => r.total,
                      }).map((m) => (
                        <tr key={m.method}>
                          <td className="px-3 py-2 font-medium text-slate-900">{m.method}</td>
                          <td className="px-3 py-2 text-center">{m.count}</td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {formatCurrency(m.total, sym)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase text-slate-700 mb-2">
                  Itemized Donations Ledger ({bundle.donationsInPeriod.length})
                </h3>
                <div className="max-h-[420px] overflow-auto border border-slate-200 rounded-lg print:max-h-none print:overflow-visible">
                <table className="w-full text-xs">
                  <thead className={getTableHeaderClass(org.table_header_theme, true)}>
                    <tr>
                      {renderSortTh('ledger', 'date', 'Date', 'left', 'desc')}
                      {renderSortTh('ledger', 'receipt', 'Receipt #')}
                      {renderSortTh('ledger', 'donor', 'Donor')}
                      {renderSortTh('ledger', 'fund', 'Fund')}
                      {renderSortTh('ledger', 'method', 'Method')}
                      {renderSortTh('ledger', 'amount', 'Amount', 'right', 'desc')}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortRows('ledger', bundle.donationsInPeriod, {
                      date: (r) => r.donation_date,
                      receipt: (r) => r.receipt_number || '',
                      donor: (r) => r.donor_display_name || '',
                      fund: (r) => r.fund_name || '',
                      method: (r) => r.payment_method,
                      amount: (r) => r.amount,
                    }).map((dn) => (
                      <tr key={dn.id}>
                        <td className="px-3 py-2">{formatDateDisplay(dn.donation_date)}</td>
                        <td className="px-3 py-2 font-mono">{dn.receipt_number}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {dn.donor_display_name}
                        </td>
                        <td className="px-3 py-2">{dn.fund_name}</td>
                        <td className="px-3 py-2">{dn.payment_method}</td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {formatCurrency(dn.amount, sym)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'in-kind' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                  <span className="text-xs text-slate-500 uppercase font-semibold">
                    In-Kind Gifts in Period
                  </span>
                  <p className="text-xl font-bold text-slate-900 mt-1">
                    {(bundle.inKindDonationsInPeriod || []).length}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                  <span className="text-xs text-slate-500 uppercase font-semibold">
                    Total Estimated Value (Valued Gifts)
                  </span>
                  <p className="text-xl font-bold text-emerald-800 mt-1">
                    {formatCurrency(
                      (bundle.inKindDonationsInPeriod || []).reduce((acc, d) => acc + d.amount, 0),
                      sym
                    )}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase text-slate-700 mb-2">
                  Itemized In-Kind Gifts ({(bundle.inKindDonationsInPeriod || []).length})
                </h3>
                <div className="max-h-[520px] overflow-auto border border-slate-200 rounded-lg print:max-h-none print:overflow-visible">
                  <table className="w-full text-xs">
                    <thead className={getTableHeaderClass(org.table_header_theme, true)}>
                      <tr>
                        {renderSortTh('inKind', 'date', 'Date', 'left', 'desc')}
                        {renderSortTh('inKind', 'receipt', 'Receipt #')}
                        {renderSortTh('inKind', 'donor', 'Donor')}
                        {renderSortTh('inKind', 'fund', 'Fund')}
                        {renderSortTh('inKind', 'description', 'Description')}
                        {renderSortTh('inKind', 'amount', 'Est. Value', 'right', 'desc')}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(bundle.inKindDonationsInPeriod || []).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                            No In-Kind gifts recorded in this period.
                          </td>
                        </tr>
                      ) : (
                        sortRows('inKind', bundle.inKindDonationsInPeriod || [], {
                          date: (r) => r.donation_date,
                          receipt: (r) => r.receipt_number || '',
                          donor: (r) => r.donor_display_name || '',
                          fund: (r) => r.fund_name || '',
                          description: (r) => r.in_kind_description || '',
                          amount: (r) => r.amount,
                        }).map((dn) => (
                          <tr key={dn.id}>
                            <td className="px-3 py-2">{formatDateDisplay(dn.donation_date)}</td>
                            <td className="px-3 py-2 font-mono">{dn.receipt_number}</td>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {dn.donor_display_name}
                            </td>
                            <td className="px-3 py-2">{dn.fund_name}</td>
                            <td className="px-3 py-2 text-slate-700">
                              {dn.in_kind_description || dn.notes || '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">
                              {isUnvaluedInKindDonation(dn)
                                ? 'Unvalued'
                                : formatCurrency(dn.amount, sym)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'top-donors' && (() => {
            const topSortKey = tableSort['top']?.key;
            const rankComparator =
              topSortKey === 'gifts'
                ? (a: (typeof bundle.topDonorsInPeriod)[number], b: (typeof bundle.topDonorsInPeriod)[number]) =>
                    b.period_count - a.period_count
                : topSortKey === 'period' || !topSortKey
                  ? (a: (typeof bundle.topDonorsInPeriod)[number], b: (typeof bundle.topDonorsInPeriod)[number]) =>
                      b.period_total - a.period_total
                  : (a: (typeof bundle.topDonorsInPeriod)[number], b: (typeof bundle.topDonorsInPeriod)[number]) =>
                      b.lifetime_total - a.lifetime_total;
            const rankByDonorId = new Map<number, number>();
            [...bundle.topDonorsInPeriod].sort(rankComparator).forEach((row, i) => {
              rankByDonorId.set(row.donor_id, i + 1);
            });
            return (
            <div className="max-h-[520px] overflow-auto border border-slate-200 rounded-lg print:max-h-none print:overflow-visible">
              <table className="w-full text-xs">
                <thead className={getTableHeaderClass(org.table_header_theme, true)}>
                  <tr>
                    <th className="px-3 py-2.5 text-left">Rank</th>
                    {renderSortTh('top', 'donor', 'Donor')}
                    {renderSortTh('top', 'tier', 'Tier / Type')}
                    {renderSortTh('top', 'contact', 'Contact')}
                    {renderSortTh('top', 'gifts', 'Gifts', 'center', 'desc')}
                    {renderSortTh('top', 'period', 'Period Total', 'right', 'desc')}
                    {renderSortTh('top', 'lifetime', 'Lifetime Total', 'right', 'desc')}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortRows('top', bundle.topDonorsInPeriod, {
                    donor: (r) => r.display_name,
                    tier: (r) => `${r.donor_tier} ${r.donor_type}`,
                    contact: (r) => r.email || r.phone || '',
                    gifts: (r) => r.period_count,
                    period: (r) => r.period_total,
                    lifetime: (r) => r.lifetime_total,
                  }).map((d) => (
                    <tr key={d.donor_id}>
                      <td className="px-3 py-2.5 font-bold text-slate-500">
                        #{rankByDonorId.get(d.donor_id) ?? 0}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">
                        {d.display_name}
                      </td>
                      <td className="px-3 py-2.5">
                        {d.donor_tier} ({d.donor_type})
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {[d.email, d.phone].filter(Boolean).join(' • ') || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-center">{d.period_count}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-emerald-800">
                        {formatCurrency(d.period_total, sym)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium">
                        {formatCurrency(d.lifetime_total, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            );
          })()}

          {activeTab === 'lybunt' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">
                  LYBUNT Donors — Gave Last Year, Not Yet Renewed This Year (
                  {bundle.lybuntDonors.length})
                </h3>
                <p className="text-xs text-slate-500 mb-2">
                  High-priority warm supporters who contributed in the prior year and have $0 recorded in the reference year.
                </p>
                <div className="max-h-[520px] overflow-auto border border-slate-200 rounded-lg print:max-h-none print:overflow-visible">
                <table className="w-full text-xs">
                  <thead className={getTableHeaderClass(org.table_header_theme, true)}>
                    <tr>
                      {renderSortTh('lybunt', 'donor', 'Donor')}
                      {renderSortTh('lybunt', 'contact', 'Contact')}
                      {renderSortTh('lybunt', 'last', 'Last Gift Date', 'left', 'desc')}
                      {renderSortTh('lybunt', 'prior', 'Last Year Gift', 'right', 'desc')}
                      {renderSortTh('lybunt', 'lifetime', 'Lifetime Giving', 'right', 'desc')}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.lybuntDonors.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                          No LYBUNT lapsed donors found!
                        </td>
                      </tr>
                    ) : (
                      sortRows('lybunt', bundle.lybuntDonors, {
                        donor: (r) => r.display_name,
                        contact: (r) => r.email || r.phone || '',
                        last: (r) => r.last_donation_date || '',
                        prior: (r) => r.prior_year_total,
                        lifetime: (r) => r.lifetime_total,
                      }).map((d) => (
                        <tr key={d.id}>
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {d.display_name}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {[d.email, d.phone].filter(Boolean).join(' • ')}
                          </td>
                          <td className="px-3 py-2">{formatDateDisplay(d.last_donation_date)}</td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {formatCurrency(d.prior_year_total, sym)}
                          </td>
                          <td className="px-3 py-2 text-right font-bold">
                            {formatCurrency(d.lifetime_total, sym)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'sybunt' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">
                  SYBUNT Donors — Gave Some Prior Year, Not Yet This Year (
                  {bundle.sybuntDonors.length})
                </h3>
                <p className="text-xs text-slate-500 mb-2">
                  Supporters who gave in earlier years before last year and have $0 recorded in the reference year.
                </p>
                <div className="max-h-[520px] overflow-auto border border-slate-200 rounded-lg print:max-h-none print:overflow-visible">
                <table className="w-full text-xs">
                  <thead className={getTableHeaderClass(org.table_header_theme, true)}>
                    <tr>
                      {renderSortTh('sybunt', 'donor', 'Donor')}
                      {renderSortTh('sybunt', 'contact', 'Contact')}
                      {renderSortTh('sybunt', 'last', 'Last Gift Date', 'left', 'desc')}
                      {renderSortTh('sybunt', 'lifetime', 'Lifetime Giving', 'right', 'desc')}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bundle.sybuntDonors.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                          No SYBUNT donors found.
                        </td>
                      </tr>
                    ) : (
                      sortRows('sybunt', bundle.sybuntDonors, {
                        donor: (r) => r.display_name,
                        contact: (r) => r.email || r.phone || '',
                        last: (r) => r.last_donation_date || '',
                        lifetime: (r) => r.lifetime_total,
                      }).map((d) => (
                        <tr key={d.id}>
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {d.display_name}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {[d.email, d.phone].filter(Boolean).join(' • ')}
                          </td>
                          <td className="px-3 py-2">{formatDateDisplay(d.last_donation_date)}</td>
                          <td className="px-3 py-2 text-right font-bold">
                            {formatCurrency(d.lifetime_total, sym)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'grants' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-bold uppercase text-slate-700 mb-2">
                  Grant Applications &amp; Awards by Stage
                </h3>
                <div className="overflow-x-auto">
                <table className="w-full text-xs border border-slate-200">
                  <thead className={getTableHeaderClass(org.table_header_theme)}>
                    <tr>
                      {renderSortTh('grantsStage', 'status', 'Pipeline Stage')}
                      {renderSortTh('grantsStage', 'count', 'Applications', 'center', 'desc')}
                      {renderSortTh('grantsStage', 'requested', 'Amount Requested', 'right', 'desc')}
                      {renderSortTh('grantsStage', 'awarded', 'Amount Awarded', 'right', 'desc')}
                      {renderSortTh('grantsStage', 'received', 'Disbursed / Received', 'right', 'desc')}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortRows('grantsStage', bundle.grantsByStatus, {
                      status: (r) => r.status,
                      count: (r) => r.count,
                      requested: (r) => r.requested,
                      awarded: (r) => r.awarded,
                      received: (r) => r.received,
                    }).map((g) => (
                      <tr key={g.status}>
                        <td className="px-3 py-2">
                          <GrantStatusBadge status={g.status} />
                        </td>
                        <td className="px-3 py-2 text-center font-semibold">{g.count}</td>
                        <td className="px-3 py-2 text-right">
                          {formatCurrency(g.requested, sym)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-indigo-800">
                          {formatCurrency(g.awarded, sym)}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-700">
                          {formatCurrency(g.received, sym)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase text-slate-700 mb-2">
                  Grant Payments Received in Selected Period ({bundle.grantPaymentsInPeriod.length})
                </h3>
                <div className="overflow-x-auto">
                <table className="w-full text-xs border border-slate-200">
                  <thead className={getTableHeaderClass(org.table_header_theme)}>
                    <tr>
                      {renderSortTh('grantPay', 'date', 'Date', 'left', 'desc')}
                      {renderSortTh('grantPay', 'grantor', 'Grantor')}
                      {renderSortTh('grantPay', 'title', 'Grant Title')}
                      {renderSortTh('grantPay', 'method', 'Method / Ref')}
                      {renderSortTh('grantPay', 'amount', 'Amount Received', 'right', 'desc')}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortRows('grantPay', bundle.grantPaymentsInPeriod, {
                      date: (r) => r.payment_date,
                      grantor: (r) => r.grantor_name || '',
                      title: (r) => r.grant_title || '',
                      method: (r) => r.payment_method,
                      amount: (r) => r.amount,
                    }).map((gp) => (
                      <tr key={gp.id}>
                        <td className="px-3 py-2">{formatDateDisplay(gp.payment_date)}</td>
                        <td className="px-3 py-2 font-semibold">{gp.grantor_name}</td>
                        <td className="px-3 py-2">{gp.grant_title}</td>
                        <td className="px-3 py-2">
                          {gp.payment_method} {gp.reference_number ? `(${gp.reference_number})` : ''}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-700">
                          {formatCurrency(gp.amount, sym)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ANNUAL TAX STATEMENTS PRINTABLE STACK */}
      {activeTab === 'tax-statements' && (
        <div className="space-y-6">
          <style>{`
            @media print {
              @page {
                size: letter;
                margin-top: ${org.document_top_margin_in ?? 0.75}in;
                margin-bottom: ${org.document_bottom_margin_in ?? 0.75}in;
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
          {taxStatements.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-400">
              No donor contributions recorded for tax year {taxYear}.
            </div>
          ) : (
            taxStatements.map((stmt, idx) => {
              const isPersonalDelivery = Boolean(
                stmt.personal_delivery || stmt.donations.some((dn) => dn.personal_delivery)
              );
              return (
              <div
                key={stmt.donor.id}
                className={`thank-you-letter-page bg-white rounded-xl border border-slate-300 px-8 shadow-xs max-w-3xl mx-auto ${idx < taxStatements.length - 1 ? 'print-page-break' : ''
                  }`}
                style={{
                  paddingTop: `${org.document_top_margin_in ?? 0.75}in`,
                  paddingBottom: `${org.document_bottom_margin_in ?? 0.75}in`,
                }}
              >
                <LetterDocumentLayout
                  org={org}
                  year={stmt.year}
                  headerSubtitle={`${stmt.year} Annual Charitable Contribution Statement`}
                  omitSignature={isPersonalDelivery}
                >
                  <div
                    className="flex justify-between"
                    style={{ fontSize: `${org.tax_statement_body_font_size ?? 14}px` }}
                  >
                    {isPersonalDelivery ? (
                      <div
                        data-testid="personal-delivery-blank-recipient"
                        className="min-h-[4.5rem]"
                        aria-hidden="true"
                      />
                    ) : (
                      <div>
                        <div className="font-bold text-slate-900">{stmt.donor.envelope_name}</div>
                        {stmt.donor.address_line1 && <div>{stmt.donor.address_line1}</div>}
                        {stmt.donor.address_line2 && <div>{stmt.donor.address_line2}</div>}
                        {(stmt.donor.city || stmt.donor.state) && (
                          <div>
                            {[stmt.donor.city, stmt.donor.state, stmt.donor.postal_code]
                              .filter(Boolean)
                              .join(', ')}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="text-right text-[0.85em] text-slate-500">
                      <div>Statement Year: {stmt.year}</div>
                      <div>Total Gifts: {stmt.donations.length}</div>
                    </div>
                  </div>

                  {(() => {
                    const orgName = org.org_name || 'Our Organization';
                    const einStr = org.ein || 'On File';
                    const taxNote = (org.tax_statement_boilerplate || '')
                      .replace(/\{\{org_name\}\}/g, orgName)
                      .replace(/\{\{ein\}\}/g, einStr);
                    const rawBody = isPersonalDelivery
                      ? org.personal_delivery_tax_statement_body_template ??
                        'Thank you for your generous support of {{org_name}} during {{year}}. Below is your official itemized annual contribution record for tax filing purposes.\n\n{{donations_table}}'
                      : org.tax_statement_body_template ??
                        'Dear {{salutation}}, thank you for your generous support of {{org_name}} during {{year}}. Below is your official itemized annual contribution record for tax filing purposes.\n\n{{donations_table}}';
                    const replaceBodyTokens = (text: string) => {
                      const out = text
                        .replace(
                          /\{\{salutation\}\}/g,
                          isPersonalDelivery ? '' : stmt.donor.salutation || 'Friend'
                        )
                        .replace(
                          /\{\{donor_name\}\}/g,
                          isPersonalDelivery ? '' : stmt.donor.envelope_name || 'Valued Supporter'
                        )
                        .replace(/\{\{org_name\}\}/g, orgName)
                        .replace(/\{\{year\}\}/g, String(stmt.year))
                        .replace(/\{\{ein\}\}/g, einStr)
                        .replace(/\{\{tax_statement\}\}/g, taxNote);
                      return isPersonalDelivery ? out.replace(/^Dear\s*,?\s*/i, '') : out;
                    };

                    const donationsTableEl = (
                      <table
                        className="w-full border border-slate-200"
                        style={{ fontSize: `${org.tax_statement_table_font_size ?? 10}px` }}
                      >
                        <thead
                          className={getTableHeaderClass(org.table_header_theme)}
                          style={{ fontSize: `${org.tax_statement_table_header_font_size ?? 10}px` }}
                        >
                          <tr>
                            {renderSortTh('tax', 'date', 'Date', 'left', 'desc')}
                            {renderSortTh('tax', 'receipt', 'Receipt #')}
                            {renderSortTh('tax', 'fund', 'Fund / Designation')}
                            {renderSortTh('tax', 'method', 'Method')}
                            {renderSortTh('tax', 'amount', 'Gift Amount', 'right', 'desc')}
                            {renderSortTh('tax', 'deductible', 'Tax-Deductible', 'right', 'desc')}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sortRows('tax', stmt.donations, {
                            date: (r) => r.donation_date,
                            receipt: (r) => r.receipt_number || '',
                            fund: (r) => r.fund_name || '',
                            method: (r) => r.payment_method,
                            amount: (r) => r.amount,
                            deductible: (r) => r.tax_deductible_amount,
                          }).map((dn) => (
                            <tr key={dn.id}>
                              <td className="px-3 py-2">{formatDateDisplay(dn.donation_date)}</td>
                              <td className="px-3 py-2 font-mono">{dn.receipt_number}</td>
                              <td className="px-3 py-2">
                                <div>{dn.fund_name}</div>
                                {dn.in_kind_description && (
                                  <div className="text-[11px] text-slate-500">
                                    In-Kind: {dn.in_kind_description}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2">{dn.payment_method}</td>
                              <td className="px-3 py-2 text-right">
                                {isUnvaluedInKindDonation(dn)
                                  ? 'In-Kind (Non-Cash)'
                                  : formatCurrency(dn.amount, sym)}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold">
                                {isUnvaluedInKindDonation(dn)
                                  ? 'Donor Valued'
                                  : formatCurrency(dn.tax_deductible_amount, sym)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-emerald-50 font-bold text-slate-900">
                          <tr>
                            <td colSpan={4} className="px-3 py-2.5 text-right">
                              {stmt.year} Annual Totals:
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              {formatCurrency(stmt.totalAmount, sym)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-emerald-900">
                              {formatCurrency(stmt.totalTaxDeductible, sym)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    );

                    const tableToken = '{{donations_table}}';
                    const tableIdx = rawBody.indexOf(tableToken);
                    if (tableIdx !== -1) {
                      const before = replaceBodyTokens(rawBody.slice(0, tableIdx)).replace(/\n+$/, '');
                      const after = replaceBodyTokens(
                        rawBody.slice(tableIdx + tableToken.length)
                      ).replace(/^\n+/, '');
                      return (
                        <>
                          {before && (
                            <p
                              className="text-slate-800 leading-relaxed whitespace-pre-line"
                              style={{ fontSize: `${org.tax_statement_body_font_size ?? 14}px` }}
                            >
                              {before}
                            </p>
                          )}
                          {donationsTableEl}
                          {after && (
                            <p
                              className="text-slate-800 leading-relaxed whitespace-pre-line"
                              style={{ fontSize: `${org.tax_statement_body_font_size ?? 14}px` }}
                            >
                              {after}
                            </p>
                          )}
                        </>
                      );
                    }

                    const rendered = replaceBodyTokens(rawBody);
                    return (
                      <>
                        {rendered && (
                          <p
                            className="text-slate-800 leading-relaxed whitespace-pre-line"
                            style={{ fontSize: `${org.tax_statement_body_font_size ?? 14}px` }}
                          >
                            {rendered}
                          </p>
                        )}
                        {donationsTableEl}
                      </>
                    );
                  })()}
                </LetterDocumentLayout>
              </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
