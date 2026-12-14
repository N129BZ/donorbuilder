import React from 'react';
import type { Donation, OrgSettings } from '../../shared/types';
import {
  formatCurrency,
  formatDateDisplay,
  isUnvaluedInKindDonation,
  renderThankYouLetterBody,
} from '../../shared/formatters';
import { LetterDocumentLayout } from './LetterDocumentLayout';

export const ThankYouLetterSheet: React.FC<{
  donation: Donation;
  org: OrgSettings;
  letterDate: string;
}> = ({ donation, org, letterDate }) => {
  const sym = org.currency_symbol || '$';
  const letterYear = (letterDate || donation.donation_date || '').slice(0, 4) || new Date().getFullYear();
  const isPersonalDelivery = Boolean(donation.personal_delivery);
  const bodyText = renderThankYouLetterBody(donation, org).replace(/\{\{signature\}\}\n?/g, '');

  return (
    <LetterDocumentLayout org={org} year={letterYear} omitSignature={isPersonalDelivery}>
      <div
        className="flex justify-between"
        style={{ fontSize: `${org.thank_you_body_font_size ?? 14}px` }}
      >
        {isPersonalDelivery ? (
          <div
            data-testid="personal-delivery-blank-recipient"
            className="min-h-[4.5rem]"
            aria-hidden="true"
          />
        ) : (
          <div className="space-y-0.5">
            <div className="font-semibold">{donation.donor_envelope_name}</div>
            {donation.donor_address_line1 && <div>{donation.donor_address_line1}</div>}
            {donation.donor_address_line2 && <div>{donation.donor_address_line2}</div>}
            {(donation.donor_city || donation.donor_state) && (
              <div>
                {[donation.donor_city, donation.donor_state, donation.donor_postal_code]
                  .filter(Boolean)
                  .join(', ')}
              </div>
            )}
          </div>
        )}
        <div className="text-right text-[0.85em] text-slate-600">
          <div>Date: {formatDateDisplay(letterDate)}</div>
          <div className="font-mono mt-0.5">Receipt #: {donation.receipt_number}</div>
        </div>
      </div>

      <div
        className="whitespace-pre-line leading-relaxed text-slate-900"
        style={{ fontSize: `${org.thank_you_body_font_size ?? 14}px` }}
      >
        {bodyText}
      </div>

      <div
        className="pt-4 border-t border-dashed border-slate-300 bg-slate-50 rounded-lg p-4 text-[0.85em]"
        style={{ fontSize: `${Math.round((org.thank_you_body_font_size ?? 14) * 0.85)}px` }}
      >
        <div className="font-bold uppercase text-slate-700 mb-2">
          Official Tax Contribution Receipt
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <span className="text-slate-500 block">Receipt #</span>
            <span className="font-mono font-semibold">{donation.receipt_number}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Date Received</span>
            <span className="font-semibold">{formatDateDisplay(donation.donation_date)}</span>
          </div>
          <div>
            <span className="text-slate-500 block">
              {isUnvaluedInKindDonation(donation) ? 'In-Kind Gift' : 'Gift Amount'}
            </span>
            <span className="font-semibold">
              {isUnvaluedInKindDonation(donation)
                ? donation.in_kind_description || 'Non-Cash Item'
                : formatCurrency(donation.amount, sym)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Tax-Deductible</span>
            <span className="font-bold text-emerald-800">
              {isUnvaluedInKindDonation(donation)
                ? 'Donor Valued (Non-Cash)'
                : formatCurrency(donation.tax_deductible_amount, sym)}
            </span>
          </div>
        </div>
      </div>
    </LetterDocumentLayout>
  );
};
