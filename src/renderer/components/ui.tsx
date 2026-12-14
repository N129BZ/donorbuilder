import React from 'react';
import { X, AlertTriangle, CheckCircle2, Info, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react';
import type {
  GrantStatus,
  SidebarTheme,
  TableHeaderTheme,
  ThankYouStatus,
} from '../../shared/types';
import { formatDateDisplay } from '../../shared/formatters';

export interface TableHeaderThemeConfig {
  label: string;
  headerClass: string;
  swatchBg: string;
  swatchText: string;
  swatchHexBg: string;
  swatchHexText: string;
  swatchHexBorder: string;
}

export const TABLE_HEADER_THEMES: Record<TableHeaderTheme, TableHeaderThemeConfig> = {
  emerald: {
    label: 'Emerald Green (Default)',
    headerClass: 'bg-emerald-600 border-b border-emerald-700 text-white',
    swatchBg: 'bg-emerald-600',
    swatchText: 'text-white',
    swatchHexBg: '#059669',
    swatchHexText: '#ffffff',
    swatchHexBorder: '#047857',
  },
  'slate-light': {
    label: 'Classic Slate Light',
    headerClass: 'bg-slate-50 border-b border-slate-200 text-slate-600',
    swatchBg: 'bg-slate-100',
    swatchText: 'text-slate-700',
    swatchHexBg: '#f1f5f9',
    swatchHexText: '#334155',
    swatchHexBorder: '#cbd5e1',
  },
  'slate-dark': {
    label: 'Charcoal Slate',
    headerClass: 'bg-slate-800 border-b border-slate-900 text-white',
    swatchBg: 'bg-slate-800',
    swatchText: 'text-white',
    swatchHexBg: '#1e293b',
    swatchHexText: '#ffffff',
    swatchHexBorder: '#0f172a',
  },
  navy: {
    label: 'Deep Navy',
    headerClass: 'bg-blue-900 border-b border-blue-950 text-white',
    swatchBg: 'bg-blue-900',
    swatchText: 'text-white',
    swatchHexBg: '#1e3a8a',
    swatchHexText: '#ffffff',
    swatchHexBorder: '#172554',
  },
  teal: {
    label: 'Ocean Teal',
    headerClass: 'bg-teal-600 border-b border-teal-700 text-white',
    swatchBg: 'bg-teal-600',
    swatchText: 'text-white',
    swatchHexBg: '#0d9488',
    swatchHexText: '#ffffff',
    swatchHexBorder: '#0f766e',
  },
  indigo: {
    label: 'Royal Indigo',
    headerClass: 'bg-indigo-700 border-b border-indigo-800 text-white',
    swatchBg: 'bg-indigo-700',
    swatchText: 'text-white',
    swatchHexBg: '#4338ca',
    swatchHexText: '#ffffff',
    swatchHexBorder: '#3730a3',
  },
  burgundy: {
    label: 'Warm Burgundy',
    headerClass: 'bg-rose-900 border-b border-rose-950 text-white',
    swatchBg: 'bg-rose-900',
    swatchText: 'text-white',
    swatchHexBg: '#881337',
    swatchHexText: '#ffffff',
    swatchHexBorder: '#4c0519',
  },
  rose: {
    label: 'Warm Rose',
    headerClass: 'bg-rose-600 border-b border-rose-700 text-white',
    swatchBg: 'bg-rose-600',
    swatchText: 'text-white',
    swatchHexBg: '#e11d48',
    swatchHexText: '#ffffff',
    swatchHexBorder: '#be123c',
  },
};

export interface SidebarThemeConfig {
  label: string;
  bg: string;
  border: string;
  brandTitle: string;
  brandSubtitle: string;
  groupLabel: string;
  itemText: string;
  hoverBg: string;
  hoverText: string;
  activeBg: string;
  activeText: string;
  activeBadgeBg: string;
  activeBadgeText: string;
  badgeBg: string;
  badgeText: string;
  controlBg: string;
  controlHoverBg: string;
  controlText: string;
  muted: string;
  roleAdmin: string;
  roleUser: string;
}

export const SIDEBAR_THEMES: Record<SidebarTheme, SidebarThemeConfig> = {
  'slate-dark': {
    label: 'Midnight Slate (Default)',
    bg: '#0f172a',
    border: '#1e293b',
    brandTitle: '#ffffff',
    brandSubtitle: '#34d399',
    groupLabel: '#64748b',
    itemText: '#cbd5e1',
    hoverBg: '#1e293b',
    hoverText: '#ffffff',
    activeBg: '#059669',
    activeText: '#ffffff',
    activeBadgeBg: '#047857',
    activeBadgeText: '#d1fae5',
    badgeBg: '#1e293b',
    badgeText: '#94a3b8',
    controlBg: '#1e293b',
    controlHoverBg: '#334155',
    controlText: '#e2e8f0',
    muted: '#94a3b8',
    roleAdmin: '#fb7185',
    roleUser: '#34d399',
  },
  navy: {
    label: 'Deep Navy',
    bg: '#0f2342',
    border: '#1d355d',
    brandTitle: '#ffffff',
    brandSubtitle: '#7dd3fc',
    groupLabel: '#7da0ca',
    itemText: '#dbeafe',
    hoverBg: '#18345e',
    hoverText: '#ffffff',
    activeBg: '#2563eb',
    activeText: '#ffffff',
    activeBadgeBg: '#1d4ed8',
    activeBadgeText: '#dbeafe',
    badgeBg: '#18345e',
    badgeText: '#93c5fd',
    controlBg: '#18345e',
    controlHoverBg: '#23477d',
    controlText: '#eff6ff',
    muted: '#93c5fd',
    roleAdmin: '#fda4af',
    roleUser: '#7dd3fc',
  },
  'emerald-dark': {
    label: 'Forest Emerald',
    bg: '#052e22',
    border: '#0a4735',
    brandTitle: '#ffffff',
    brandSubtitle: '#6ee7b7',
    groupLabel: '#6ee7b7',
    itemText: '#d1fae5',
    hoverBg: '#094232',
    hoverText: '#ffffff',
    activeBg: '#059669',
    activeText: '#ffffff',
    activeBadgeBg: '#047857',
    activeBadgeText: '#ecfdf5',
    badgeBg: '#094232',
    badgeText: '#a7f3d0',
    controlBg: '#094232',
    controlHoverBg: '#0d5943',
    controlText: '#ecfdf5',
    muted: '#a7f3d0',
    roleAdmin: '#fda4af',
    roleUser: '#6ee7b7',
  },
  'teal-dark': {
    label: 'Ocean Teal',
    bg: '#0c363c',
    border: '#154c54',
    brandTitle: '#ffffff',
    brandSubtitle: '#5eead4',
    groupLabel: '#5eead4',
    itemText: '#ccfbf1',
    hoverBg: '#134b53',
    hoverText: '#ffffff',
    activeBg: '#0d9488',
    activeText: '#ffffff',
    activeBadgeBg: '#0f766e',
    activeBadgeText: '#f0fdfa',
    badgeBg: '#134b53',
    badgeText: '#99f6e4',
    controlBg: '#134b53',
    controlHoverBg: '#1b626c',
    controlText: '#f0fdfa',
    muted: '#99f6e4',
    roleAdmin: '#fda4af',
    roleUser: '#5eead4',
  },
  'indigo-dark': {
    label: 'Royal Indigo',
    bg: '#1e1b4b',
    border: '#312e81',
    brandTitle: '#ffffff',
    brandSubtitle: '#a5b4fc',
    groupLabel: '#818cf8',
    itemText: '#e0e7ff',
    hoverBg: '#2a2668',
    hoverText: '#ffffff',
    activeBg: '#4f46e5',
    activeText: '#ffffff',
    activeBadgeBg: '#4338ca',
    activeBadgeText: '#e0e7ff',
    badgeBg: '#2a2668',
    badgeText: '#c7d2fe',
    controlBg: '#2a2668',
    controlHoverBg: '#3730a3',
    controlText: '#eef2ff',
    muted: '#a5b4fc',
    roleAdmin: '#fda4af',
    roleUser: '#6ee7b7',
  },
  burgundy: {
    label: 'Warm Burgundy',
    bg: '#3b0a18',
    border: '#5c1328',
    brandTitle: '#ffffff',
    brandSubtitle: '#fda4af',
    groupLabel: '#fb7185',
    itemText: '#ffe4e6',
    hoverBg: '#541124',
    hoverText: '#ffffff',
    activeBg: '#be123c',
    activeText: '#ffffff',
    activeBadgeBg: '#9f1239',
    activeBadgeText: '#ffe4e6',
    badgeBg: '#541124',
    badgeText: '#fecdd3',
    controlBg: '#541124',
    controlHoverBg: '#701730',
    controlText: '#fff1f2',
    muted: '#fecdd3',
    roleAdmin: '#fde047',
    roleUser: '#6ee7b7',
  },
  'slate-light': {
    label: 'Classic Light Slate',
    bg: '#f1f5f9',
    border: '#cbd5e1',
    brandTitle: '#0f172a',
    brandSubtitle: '#047857',
    groupLabel: '#64748b',
    itemText: '#334155',
    hoverBg: '#e2e8f0',
    hoverText: '#0f172a',
    activeBg: '#059669',
    activeText: '#ffffff',
    activeBadgeBg: '#047857',
    activeBadgeText: '#ecfdf5',
    badgeBg: '#e2e8f0',
    badgeText: '#475569',
    controlBg: '#e2e8f0',
    controlHoverBg: '#cbd5e1',
    controlText: '#1e293b',
    muted: '#475569',
    roleAdmin: '#be123c',
    roleUser: '#047857',
  },
  'sand-light': {
    label: 'Warm Ivory & Sage',
    bg: '#f5f4ee',
    border: '#dddad0',
    brandTitle: '#1c1917',
    brandSubtitle: '#0f766e',
    groupLabel: '#78716c',
    itemText: '#292524',
    hoverBg: '#e8e5dc',
    hoverText: '#1c1917',
    activeBg: '#0f766e',
    activeText: '#ffffff',
    activeBadgeBg: '#115e59',
    activeBadgeText: '#f0fdfa',
    badgeBg: '#e8e5dc',
    badgeText: '#57534e',
    controlBg: '#e8e5dc',
    controlHoverBg: '#dad5c8',
    controlText: '#1c1917',
    muted: '#57534e',
    roleAdmin: '#be123c',
    roleUser: '#0f766e',
  },
};

export function getSidebarStyleVars(theme?: SidebarTheme): React.CSSProperties {
  const t = SIDEBAR_THEMES[theme || 'slate-dark'] || SIDEBAR_THEMES['slate-dark'];
  return {
    '--sb-bg': t.bg,
    '--sb-border': t.border,
    '--sb-brand-title': t.brandTitle,
    '--sb-brand-subtitle': t.brandSubtitle,
    '--sb-group-label': t.groupLabel,
    '--sb-item-text': t.itemText,
    '--sb-hover-bg': t.hoverBg,
    '--sb-hover-text': t.hoverText,
    '--sb-active-bg': t.activeBg,
    '--sb-active-text': t.activeText,
    '--sb-active-badge-bg': t.activeBadgeBg,
    '--sb-active-badge-text': t.activeBadgeText,
    '--sb-badge-bg': t.badgeBg,
    '--sb-badge-text': t.badgeText,
    '--sb-control-bg': t.controlBg,
    '--sb-control-hover-bg': t.controlHoverBg,
    '--sb-control-text': t.controlText,
    '--sb-muted': t.muted,
    '--sb-role-admin': t.roleAdmin,
    '--sb-role-user': t.roleUser,
  } as React.CSSProperties;
}

export function getTableHeaderClass(theme?: TableHeaderTheme, sticky = false): string {
  const entry = TABLE_HEADER_THEMES[theme || 'emerald'] || TABLE_HEADER_THEMES.emerald;
  return `${sticky ? 'sticky top-0 z-10 ' : ''}${entry.headerClass} text-xs font-semibold uppercase`;
}

export const SortIndicator: React.FC<{ active: boolean; dir: 'asc' | 'desc' }> = ({
  active,
  dir,
}) =>
  active ? (
    dir === 'asc' ? (
      <ArrowUp className="no-print w-3.5 h-3.5 inline ml-1 opacity-95 shrink-0" />
    ) : (
      <ArrowDown className="no-print w-3.5 h-3.5 inline ml-1 opacity-95 shrink-0" />
    )
  ) : (
    <ArrowUpDown className="no-print w-3.5 h-3.5 inline ml-1 opacity-45 shrink-0" />
  );

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export const Modal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, subtitle, maxWidthClass = 'max-w-3xl', onClose, children }) => {
  if (!open) return null;
  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`bg-white rounded-xl shadow-2xl border border-slate-200 w-full ${maxWidthClass} max-h-[92dvh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50/80">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-900 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = true,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <Modal open={open} title={title} maxWidthClass="max-w-md" onClose={onCancel}>
      <div className="flex items-start gap-3">
        <div
          className={`p-2 rounded-lg shrink-0 ${
            danger ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
          }`}
        >
          <AlertTriangle className="w-5 h-5" />
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
      </div>
      <div className="flex justify-end gap-2.5 mt-6 pt-4 border-t border-slate-100">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-medium text-white rounded-lg ${
            danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
};

export const ToastStack: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}> = ({ toasts, onDismiss }) => {
  if (!toasts.length) return null;
  return (
    <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
            t.type === 'success'
              ? 'bg-emerald-950 text-emerald-50 border-emerald-800'
              : t.type === 'error'
              ? 'bg-rose-950 text-rose-50 border-rose-800'
              : 'bg-slate-900 text-slate-50 border-slate-700'
          }`}
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          {t.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
          {t.type === 'info' && <Info className="w-4 h-4 text-sky-400 shrink-0" />}
          <span className="flex-1">{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-slate-400 hover:text-white p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export const ThankYouBadge: React.FC<{ status: ThankYouStatus; sentDate?: string }> = ({
  status,
  sentDate,
}) => {
  if (status === 'Sent') {
    const formattedDate = sentDate ? formatDateDisplay(sentDate) : '';
    return (
      <span
        title={formattedDate ? `Sent on ${formattedDate}` : 'Sent'}
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        Sent {formattedDate ? `(${formattedDate})` : ''}
      </span>
    );
  }
  if (status === 'Not Required') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
        Not Required
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
      Pending Letter
    </span>
  );
};

export const GrantStatusBadge: React.FC<{ status: GrantStatus }> = ({ status }) => {
  const styles: Record<GrantStatus, string> = {
    Researching: 'bg-slate-100 text-slate-700',
    'LOI Submitted': 'bg-indigo-50 text-indigo-700',
    Drafting: 'bg-sky-100 text-sky-800',
    Submitted: 'bg-blue-100 text-blue-800',
    'Under Review': 'bg-violet-100 text-violet-800',
    Awarded: 'bg-emerald-100 text-emerald-800',
    Active: 'bg-teal-100 text-teal-800',
    'Reporting Due': 'bg-amber-100 text-amber-800',
    Completed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    Declined: 'bg-rose-100 text-rose-700',
    Withdrawn: 'bg-slate-200 text-slate-600',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
        styles[status] || 'bg-slate-100 text-slate-700'
      }`}
    >
      {status}
    </span>
  );
};

export const StatCard: React.FC<{
  label: string;
  value: string;
  subtext?: string;
  icon: React.ReactNode;
  accentClass?: string;
  onClick?: () => void;
}> = ({ label, value, subtext, icon, accentClass = 'bg-emerald-50 text-emerald-700', onClick }) => (
  <div
    onClick={onClick}
    className={`bg-white rounded-xl border border-slate-200/90 p-5 shadow-xs transition ${
      onClick ? 'cursor-pointer hover:border-emerald-400 hover:shadow-md' : ''
    }`}
  >
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
        <p className="text-2xl font-bold text-slate-900 mt-1.5 tracking-tight">{value}</p>
        {subtext && <p className="text-xs text-slate-500 mt-1">{subtext}</p>}
      </div>
      <div className={`p-2.5 rounded-xl shrink-0 ${accentClass}`}>{icon}</div>
    </div>
  </div>
);

export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20';

export const labelCls = 'block text-xs font-semibold text-slate-700 mb-1';
