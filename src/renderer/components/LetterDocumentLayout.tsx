import React, { useEffect, useState } from 'react';
import type { OrgSettings } from '../../shared/types';

const DEFAULT_HEADER_TEMPLATE =
  '{{address_line1}}\n{{city_state_zip}}\n{{phone}}\nEIN: {{ein}}';

const DEFAULT_FOOTER_TEMPLATE =
  'With sincere thanks for your support in {{year}},\n\n{{signature}}\n{{signatory_name}}\n{{signatory_title}}\n{{org_name}}';

export const LetterDocumentLayout: React.FC<{
  org: OrgSettings;
  year: string | number;
  headerSubtitle?: string;
  omitSignature?: boolean;
  children: React.ReactNode;
}> = ({ org, year, headerSubtitle, omitSignature = false, children }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [org.thank_you_logo_url]);

  const showLogo = org.thank_you_logo_enabled !== false;
  const logoUrl = (org.thank_you_logo_url ?? './images/donorbuilder-icon.svg').trim();
  const logoPos = org.thank_you_logo_position || 'top-left';
  const logoHeight = Math.min(140, Math.max(24, org.thank_you_logo_height || 56));
  const offsetX = org.thank_you_logo_offset_x || 0;
  const offsetY = org.thank_you_logo_offset_y || 0;

  const justifyClass =
    logoPos === 'top-center'
      ? 'justify-center'
      : logoPos === 'top-right'
      ? 'justify-end'
      : 'justify-start';

  const cityStateZip = [org.city, org.state, org.postal_code].filter(Boolean).join(', ');
  const rawHeader = org.document_header_template ?? DEFAULT_HEADER_TEMPLATE;
  const headerLines = rawHeader
    .replace(/\{\{org_name\}\}/g, org.org_name || '')
    .replace(/\{\{tagline\}\}/g, org.tagline || '')
    .replace(/\{\{address_line1\}\}/g, org.address_line1 || '')
    .replace(/\{\{address_line2\}\}/g, org.address_line2 || '')
    .replace(/\{\{city_state_zip\}\}/g, cityStateZip)
    .replace(/\{\{phone\}\}/g, org.phone || '')
    .replace(/\{\{email\}\}/g, org.email || '')
    .replace(/\{\{website\}\}/g, org.website || '')
    .replace(/\{\{ein\}\}/g, org.ein || 'On File')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const rawFooter = org.tax_statement_footer_template ?? DEFAULT_FOOTER_TEMPLATE;
  const replaceFooterTokens = (text: string) =>
    text
      .replace(/\{\{year\}\}/g, String(year))
      .replace(/\{\{signatory_name\}\}/g, org.signatory_name || '')
      .replace(/\{\{signatory_title\}\}/g, org.signatory_title || '')
      .replace(/\{\{org_name\}\}/g, org.org_name || '')
      .replace(/\{\{ein\}\}/g, org.ein || 'On File');

  const sigText = (
    org.thank_you_signature_text ||
    org.signatory_name ||
    'Executive Director'
  ).trim();
  const showSig = Boolean(!omitSignature && org.thank_you_signature_enabled && sigText);
  const sigToken = '{{signature}}';
  const sigIdx = rawFooter.indexOf(sigToken);
  const sigBlock = omitSignature ? (
    <div
      data-testid="personal-delivery-blank-signature"
      className="h-10"
      aria-hidden="true"
    />
  ) : showSig ? (
    <div
      data-testid="thank-you-script-signature"
      style={{
        fontFamily: `'${org.thank_you_signature_font || 'Great Vibes'}', cursive`,
        fontSize: `${Math.min(56, Math.max(20, org.thank_you_signature_size || 32))}px`,
        color: org.thank_you_signature_color || '#1e3a8a',
        lineHeight: 1.15,
      }}
      className="pt-1 pb-0.5 select-none"
    >
      {sigText}
    </div>
  ) : null;

  const headerFontSize = org.document_header_font_size ?? 12;
  const footerFontSize = org.document_footer_font_size ?? 12;

  const renderFooter = () => {
    if (sigIdx !== -1) {
      const before = replaceFooterTokens(rawFooter.slice(0, sigIdx)).replace(/\n+$/, '');
      const after = replaceFooterTokens(rawFooter.slice(sigIdx + sigToken.length)).replace(
        /^\n+/,
        ''
      );
      return (
        <div
          className="text-slate-800 space-y-1"
          style={{ fontSize: `${footerFontSize}px` }}
        >
          {before && <div className="whitespace-pre-line">{before}</div>}
          {sigBlock}
          {after && <div className="whitespace-pre-line">{after}</div>}
        </div>
      );
    }

    return (
      <div
        className="text-slate-800 space-y-1"
        style={{ fontSize: `${footerFontSize}px` }}
      >
        <div className="whitespace-pre-line">{replaceFooterTokens(rawFooter)}</div>
        {sigBlock}
      </div>
    );
  };

  return (
    <div className="letter-doc-shell flex flex-col flex-1 text-slate-900">
      {/* Shared Document Header */}
      <header
        className="letter-doc-header space-y-4"
        style={{ fontSize: `${headerFontSize}px` }}
      >
        {showLogo && (
          <div
            data-testid="thank-you-logo-container"
            className={`flex ${justifyClass} overflow-visible`}
          >
            <div
              style={{
                transform: `translate(${offsetX}px, ${offsetY}px)`,
              }}
              className="inline-flex items-center"
            >
              {logoUrl && !imgError ? (
                <img
                  src={logoUrl}
                  alt={org.org_name ? `${org.org_name} logo` : 'Organization Logo'}
                  onError={() => setImgError(true)}
                  style={{ height: `${logoHeight}px` }}
                  className="w-auto max-w-full object-contain select-none"
                />
              ) : (
                <div
                  data-testid="thank-you-logo-placeholder"
                  style={{
                    height: `${logoHeight}px`,
                    minWidth: `${Math.round(logoHeight * 2.4)}px`,
                  }}
                  className="px-4 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 text-xs font-semibold flex items-center justify-center"
                >
                  Organization Logo Placeholder
                </div>
              )}
            </div>
          </div>
        )}

        <div className="border-b-2 border-emerald-700 pb-4 flex justify-between items-start gap-6 sm:gap-8">
          <div className="min-w-0 flex-1">
            <h2 className="text-[1.5em] font-bold text-emerald-900 leading-tight">{org.org_name}</h2>
            {(headerSubtitle || org.tagline) && (
              <p className="max-w-[42em] text-[0.9em] font-semibold uppercase tracking-wider leading-snug text-slate-600 mt-1">
                {headerSubtitle || org.tagline}
              </p>
            )}
          </div>
          <div className="text-right text-slate-600 space-y-0.5 shrink-0 whitespace-nowrap">
            {headerLines.map((line, i) => (
              <div key={i} className={line.startsWith('EIN:') ? 'font-semibold' : undefined}>
                {line}
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* Individual Document Body */}
      <div className="letter-doc-body flex-1 py-6 space-y-6">{children}</div>

      {/* Shared Document Footer */}
      <footer className="letter-doc-footer mt-auto pt-4">{renderFooter()}</footer>
    </div>
  );
};
