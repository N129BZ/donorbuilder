import React from 'react';
import { Check, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import type {
  AppUser,
  ColorMode,
  SidebarTheme,
  TableHeaderTheme,
  UserThemePreferences,
} from '../../shared/types';
import {
  Modal,
  SIDEBAR_THEMES,
  SidebarThemeConfig,
  TABLE_HEADER_THEMES,
  TableHeaderThemeConfig,
} from './ui';

export const UserAppearanceModal: React.FC<{
  open: boolean;
  user: AppUser;
  colorMode: ColorMode;
  sidebarTheme: SidebarTheme;
  tableHeaderTheme: TableHeaderTheme;
  onUpdatePreferences: (prefs: UserThemePreferences) => void;
  onClose: () => void;
}> = ({
  open,
  user,
  colorMode,
  sidebarTheme,
  tableHeaderTheme,
  onUpdatePreferences,
  onClose,
}) => {
  const isDefault =
    colorMode === 'light' &&
    sidebarTheme === 'slate-dark' &&
    tableHeaderTheme === 'emerald';

  return (
    <Modal
      open={open}
      title="My Theme & Color Preferences"
      subtitle={`Personal style preferences for @${user.username} (${user.display_name}) — saved only to your user account`}
      maxWidthClass="max-w-4xl"
      onClose={onClose}
    >
      <div className="space-y-6">
        {/* 1. Workspace Light / Dark Mode */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Workspace Brightness Mode
            </h3>
            <p className="text-xs text-slate-500">
              Choose between a crisp light workspace or a low-glare dark workspace.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                {
                  id: 'light' as ColorMode,
                  title: 'Light Mode',
                  desc: 'Bright white cards with high-contrast ink text',
                  icon: <Sun className="w-4 h-4 text-amber-500" />,
                  previewBg: '#f8fafc',
                  previewCard: '#ffffff',
                  previewText: '#0f172a',
                  previewBorder: '#cbd5e1',
                },
                {
                  id: 'dark' as ColorMode,
                  title: 'Dark Mode',
                  desc: 'Deep slate surfaces comfortable for low-light environments',
                  icon: <Moon className="w-4 h-4 text-sky-400" />,
                  previewBg: '#0f172a',
                  previewCard: '#1e293b',
                  previewText: '#f8fafc',
                  previewBorder: '#334155',
                },
              ] as const
            ).map((opt) => {
              const selected = colorMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePreferences({ color_mode: opt.id })}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-emerald-600 ring-2 ring-emerald-500/25 bg-emerald-50/40'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-11 h-9 rounded-lg border flex items-center justify-center shrink-0 shadow-2xs"
                      style={{
                        backgroundColor: opt.previewBg,
                        borderColor: opt.previewBorder,
                      }}
                    >
                      <div
                        className="w-7 h-5 rounded border flex items-center justify-center"
                        style={{
                          backgroundColor: opt.previewCard,
                          borderColor: opt.previewBorder,
                          color: opt.previewText,
                        }}
                      >
                        {opt.icon}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        {opt.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {opt.desc}
                      </div>
                    </div>
                  </div>
                  {selected && (
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Left-Hand Menu Panel Color Theme */}
        <div className="space-y-2.5 border-t border-slate-200 pt-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-emerald-600" />
              Left-Hand Menu Panel Theme
            </h3>
            <p className="text-xs text-slate-500">
              Select the color theme for the left navigation sidebar (and mobile slide-out menu).
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              Object.entries(SIDEBAR_THEMES) as Array<
                [SidebarTheme, SidebarThemeConfig]
              >
            ).map(([key, preset]) => {
              const selected = sidebarTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onUpdatePreferences({ sidebar_theme: key })}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    selected
                      ? 'border-emerald-600 ring-2 ring-emerald-500/25 bg-emerald-50/40'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  {/* Visual Mini Left-Menu Swatch */}
                  <div
                    className="rounded-lg border p-2 space-y-1.5 shadow-2xs"
                    style={{
                      backgroundColor: preset.bg,
                      borderColor: preset.border,
                    }}
                  >
                    <div className="flex items-center justify-between pb-1 border-b" style={{ borderColor: preset.border }}>
                      <span
                        className="text-[10px] font-bold tracking-tight truncate"
                        style={{ color: preset.brandTitle }}
                      >
                        DonorBuilder
                      </span>
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: preset.brandSubtitle }}
                      />
                    </div>
                    <div
                      className="rounded px-1.5 py-1 text-[9px] font-semibold flex items-center justify-between"
                      style={{
                        backgroundColor: preset.activeBg,
                        color: preset.activeText,
                      }}
                    >
                      <span>Dashboard</span>
                      <span
                        className="px-1 rounded-full text-[8px] font-bold"
                        style={{
                          backgroundColor: preset.activeBadgeBg,
                          color: preset.activeBadgeText,
                        }}
                      >
                        12
                      </span>
                    </div>
                    <div
                      className="rounded px-1.5 py-0.5 text-[9px] font-medium flex items-center justify-between"
                      style={{ color: preset.itemText }}
                    >
                      <span>Donors</span>
                      <span
                        className="px-1 rounded-full text-[8px] font-bold"
                        style={{
                          backgroundColor: preset.badgeBg,
                          color: preset.badgeText,
                        }}
                      >
                        48
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-slate-800 truncate">
                      {preset.label}
                    </span>
                    {selected && (
                      <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Directory & Table Column Header Theme */}
        <div className="space-y-2.5 border-t border-slate-200 pt-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Directory &amp; Table Column Header Color
            </h3>
            <p className="text-xs text-slate-500">
              Choose the color combination used for column headers across directories, ledgers, dashboard cards, and reports.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              Object.entries(TABLE_HEADER_THEMES) as Array<
                [TableHeaderTheme, TableHeaderThemeConfig]
              >
            ).map(([key, preset]) => {
              const selected = tableHeaderTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onUpdatePreferences({ table_header_theme: key })}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    selected
                      ? 'border-emerald-600 ring-2 ring-emerald-500/25 bg-emerald-50/40'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
                    <div
                      className="px-2 py-1.5 text-[9px] font-bold uppercase tracking-wide flex items-center justify-between"
                      style={{
                        backgroundColor: preset.swatchHexBg,
                        color: preset.swatchHexText,
                        borderBottom: `1px solid ${preset.swatchHexBorder}`,
                      }}
                    >
                      <span>Donor</span>
                      <span>Amount</span>
                    </div>
                    <div
                      className="px-2 py-1 text-[9px] flex items-center justify-between"
                      style={{
                        backgroundColor: colorMode === 'dark' ? '#1e293b' : '#ffffff',
                        color: colorMode === 'dark' ? '#e2e8f0' : '#334155',
                      }}
                    >
                      <span className="truncate">Jane Smith</span>
                      <span className="font-semibold">$250</span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-slate-800 truncate">
                      {preset.label}
                    </span>
                    {selected && (
                      <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            disabled={isDefault}
            onClick={() =>
              onUpdatePreferences({
                color_mode: 'light',
                sidebar_theme: 'slate-dark',
                table_header_theme: 'emerald',
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 text-xs font-medium transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Default Colors
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
};
