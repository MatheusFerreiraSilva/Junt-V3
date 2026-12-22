import React from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  Coffee,
  Compass,
  CreditCard,
  FileSpreadsheet,
  FlaskConical,
  Gauge,
  LayoutGrid,
  LineChart,
  PieChart,
  Plus,
  Scale,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  TrendingUp,
  Users,
  Vault,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import {
  getSuperTabMeta,
  type MicroenvironmentSubModule,
} from '../../domain/microenvironmentConfig';
import { useFamilyFinancialSnapshot } from '../../hooks/useFamilyFinancialSnapshot';
import type { ModuleAccentColor } from '../../types/finance';
import { formatBRL } from '../../utils/currency';

function renderSubModuleIcon(iconName: string, className: string) {
  switch (iconName) {
    case 'LayoutGrid':
      return <LayoutGrid className={className} />;
    case 'Gauge':
      return <Gauge className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'Stethoscope':
      return <Stethoscope className={className} />;
    case 'CreditCard':
      return <CreditCard className={className} />;
    case 'ArrowLeftRight':
      return <ArrowLeftRight className={className} />;
    case 'PieChart':
      return <PieChart className={className} />;
    case 'Vault':
      return <Vault className={className} />;
    case 'Shield':
      return <Shield className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'TrendingUp':
      return <TrendingUp className={className} />;
    case 'CalendarDays':
      return <CalendarDays className={className} />;
    case 'LineChart':
      return <LineChart className={className} />;
    case 'Users':
      return <Users className={className} />;
    case 'SlidersHorizontal':
      return <SlidersHorizontal className={className} />;
    case 'Compass':
      return <Compass className={className} />;
    case 'FlaskConical':
      return <FlaskConical className={className} />;
    default:
      return <LayoutGrid className={className} />;
  }
}

type HubCardAccentTheme = {
  cardSurfaceClass: string;
  iconBoxClass: string;
  kpiTextClass: string;
  ctaTextClass: string;
};

const HUB_ACCENT_THEMES: Record<ModuleAccentColor, HubCardAccentTheme> = {
  emerald: {
    cardSurfaceClass:
      'border-[#10B981]/30 hover:border-[#10B981]/65 bg-gradient-to-br from-[#10B981]/[0.09] via-[var(--bg-surface)] to-[var(--bg-surface)]',
    iconBoxClass:
      'bg-[#10B981]/15 border-[#10B981]/35 text-[#047857] dark:text-[#34D399]',
    kpiTextClass: 'text-[#047857] dark:text-[#34D399]',
    ctaTextClass: 'text-[#047857] dark:text-[#34D399]',
  },
  lime: {
    cardSurfaceClass:
      'border-[#84CC16]/35 hover:border-[#84CC16]/70 bg-gradient-to-br from-[#D2F865]/[0.14] via-[var(--bg-surface)] to-[var(--bg-surface)]',
    iconBoxClass:
      'bg-[#D2F865]/30 dark:bg-[#D2F865]/20 border-[#84CC16]/45 text-[#3F6212] dark:text-[#D2F865]',
    kpiTextClass: 'text-[#3F6212] dark:text-[#D2F865]',
    ctaTextClass: 'text-[#3F6212] dark:text-[#D2F865]',
  },
  cobalt: {
    cardSurfaceClass:
      'border-[#4B6BFB]/30 hover:border-[#4B6BFB]/65 bg-gradient-to-br from-[#4B6BFB]/[0.09] via-[var(--bg-surface)] to-[var(--bg-surface)]',
    iconBoxClass:
      'bg-[#4B6BFB]/15 border-[#4B6BFB]/35 text-[#2D4AE0] dark:text-[#7C95FF]',
    kpiTextClass: 'text-[#2D4AE0] dark:text-[#7C95FF]',
    ctaTextClass: 'text-[#2D4AE0] dark:text-[#7C95FF]',
  },
  amber: {
    cardSurfaceClass:
      'border-[#F59E0B]/35 hover:border-[#F59E0B]/70 bg-gradient-to-br from-[#F9C846]/[0.11] via-[var(--bg-surface)] to-[var(--bg-surface)]',
    iconBoxClass:
      'bg-[#F9C846]/22 border-[#F59E0B]/40 text-[#B45309] dark:text-[#F9C846]',
    kpiTextClass: 'text-[#B45309] dark:text-[#F9C846]',
    ctaTextClass: 'text-[#B45309] dark:text-[#F9C846]',
  },
  violet: {
    cardSurfaceClass:
      'border-[#8B5CF6]/30 hover:border-[#8B5CF6]/65 bg-gradient-to-br from-[#8B5CF6]/[0.10] via-[var(--bg-surface)] to-[var(--bg-surface)]',
    iconBoxClass:
      'bg-[#8B5CF6]/15 border-[#8B5CF6]/35 text-[#6D28D9] dark:text-[#A78BFA]',
    kpiTextClass: 'text-[#6D28D9] dark:text-[#A78BFA]',
    ctaTextClass: 'text-[#6D28D9] dark:text-[#A78BFA]',
  },
  sky: {
    cardSurfaceClass:
      'border-[#0EA5E9]/30 hover:border-[#0EA5E9]/65 bg-gradient-to-br from-[#0EA5E9]/[0.09] via-[var(--bg-surface)] to-[var(--bg-surface)]',
    iconBoxClass:
      'bg-[#0EA5E9]/15 border-[#0EA5E9]/35 text-[#0369A1] dark:text-[#38BDF8]',
    kpiTextClass: 'text-[#0369A1] dark:text-[#38BDF8]',
    ctaTextClass: 'text-[#0369A1] dark:text-[#38BDF8]',
  },
  coral: {
    cardSurfaceClass:
      'border-[#F15B4C]/30 hover:border-[#F15B4C]/65 bg-gradient-to-br from-[#F15B4C]/[0.09] via-[var(--bg-surface)] to-[var(--bg-surface)]',
    iconBoxClass:
      'bg-[#F15B4C]/15 border-[#F15B4C]/35 text-[#C93629] dark:text-[#F87171]',
    kpiTextClass: 'text-[#C93629] dark:text-[#F87171]',
    ctaTextClass: 'text-[#C93629] dark:text-[#F87171]',
  },
  slate: {
    cardSurfaceClass:
      'border-[var(--border-strong)] hover:border-[var(--text-secondary)] bg-[var(--bg-surface)]',
    iconBoxClass:
      'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]',
    kpiTextClass: 'text-[var(--text-primary)]',
    ctaTextClass: 'text-[var(--text-primary)]',
  },
};

const STAGGER_CLASSES = [
  'junto-hub-stagger-0',
  'junto-hub-stagger-1',
  'junto-hub-stagger-2',
  'junto-hub-stagger-3',
] as const;

export const SuperTabHubScreen: React.FC = () => {
  const { state, snapshot } = useFinanceData();
  const familySnapshot = useFamilyFinancialSnapshot();
  const {
    activeSuperTab,
    lastSubModuleBySuperTab,
    openSubModule,
    openSuperTabHub,
    openOmni,
    setImportOpen,
    setReconcilingAccountId,
    setClosingRitualOpen,
    setWhatIfDrawerOpen,
  } = useFinanceUI();

  const profileMode = state.household.profileMode;
  const meta = getSuperTabMeta(activeSuperTab, profileMode);
  const definition = snapshot.microenvironments[activeSuperTab];
  const headerAccent = HUB_ACCENT_THEMES[meta.accentColor];
  const canonicalPotsTotalCents =
    familySnapshot.potsAndFireBridge.totalNetWorthOfficialCents;

  const primaryAccountId =
    state.accounts.find((acc) => !acc.isVaultAccount)?.id ??
    state.accounts[0]?.id ??
    null;

  const visibleSubModules: MicroenvironmentSubModule[] = (
    definition?.subModules ?? []
  ).filter(
    (sub) =>
      !sub.hidden &&
      (!sub.requiresMedicalMode || profileMode === 'medical_shift'),
  );

  const lastVisitedId = lastSubModuleBySuperTab[activeSuperTab];
  const isOddOperationsLayout =
    activeSuperTab === 'operations' && visibleSubModules.length === 3;

  return (
    <section
      key={activeSuperTab}
      aria-label={`Visão da área ${meta.hubTitle}`}
      data-testid={`supertab-hub-${activeSuperTab}`}
      className="space-y-5"
    >
      {/* Cabeçalho Editorial da Super-Aba */}
      <header className="junto-hub-title-enter space-y-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider ${headerAccent.iconBoxClass}`}
          >
            {renderSubModuleIcon(meta.iconName, 'w-3.5 h-3.5')}
            <span>{meta.hubEyebrow}</span>
          </span>
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {visibleSubModules.length}{' '}
            {visibleSubModules.length === 1 ? 'bloco disponível' : 'blocos disponíveis'}
          </span>
        </div>

        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
          {meta.hubTitle}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
          {meta.hubSubtitle}
        </p>
      </header>

      {/* Grade Bento 2x2 de Blocos Coloridos */}
      {visibleSubModules.length === 0 ? (
        <div className="bento-card p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhum bloco disponível nesta área para o perfil atual.
          </p>
          <button
            type="button"
            onClick={() => openSuperTabHub('cockpit')}
            className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold cursor-pointer"
          >
            Voltar ao Cockpit
          </button>
        </div>
      ) : (
        <div
          data-testid="supertab-hub-grid"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4"
        >
          {visibleSubModules.map((sub, index) => {
            const theme = HUB_ACCENT_THEMES[sub.accentColor];
            const staggerClass = STAGGER_CLASSES[index] ?? 'junto-hub-stagger-3';
            const isLastVisited = lastVisitedId === sub.id;
            const shouldSpanTwo = isOddOperationsLayout && sub.id === 'ledger';

            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => openSubModule(activeSuperTab, sub.id)}
                data-testid={`hub-card-${sub.id}`}
                className={`junto-hub-card-enter ${staggerClass} junto-bento-card group relative text-left rounded-[1.5rem] border p-5 sm:p-6 shadow-[var(--card-shadow)] flex flex-col justify-between gap-5 min-h-[168px] cursor-pointer focus-visible:outline-none ${theme.cardSurfaceClass} ${
                  shouldSpanTwo ? 'sm:col-span-2' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${theme.iconBoxClass}`}
                    >
                      {renderSubModuleIcon(sub.iconName, 'w-5 h-5')}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] leading-snug">
                          {sub.label}
                        </h2>
                        {isLastVisited && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[10px] font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                            Último visto
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        {sub.description}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Pulso atual
                    </span>
                    <span
                      className={`text-lg sm:text-xl font-bold tabular-nums leading-tight ${
                        sub.badgeTone === 'danger'
                          ? 'text-[var(--text-coral)]'
                          : theme.kpiTextClass
                      }`}
                    >
                      {activeSuperTab === 'wealth' && sub.id === 'pots'
                        ? formatBRL(canonicalPotsTotalCents)
                        : sub.badgeText}
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold whitespace-nowrap shrink-0 transition-transform group-hover:translate-x-0.5 ${theme.ctaTextClass}`}
                  >
                    <span>Abrir</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Barra Discreta de Ações Contextuais do Hub */}
      <footer
        aria-label={`Atalhos rápidos de ${meta.hubTitle}`}
        className="flex flex-wrap items-center gap-2 pt-1"
      >
        {activeSuperTab === 'cockpit' && (
          <>
            <button
              type="button"
              onClick={() => openOmni()}
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Novo Lançamento</span>
            </button>
            {primaryAccountId && (
              <button
                type="button"
                onClick={() => setReconcilingAccountId(primaryAccountId)}
                className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5 text-[var(--text-emerald)]" />
                <span>Calibrar Saldo Real</span>
              </button>
            )}
          </>
        )}

        {activeSuperTab === 'operations' && (
          <>
            <button
              type="button"
              onClick={() => {
                openSubModule('operations', 'ledger');
                setImportOpen(true);
              }}
              data-testid="hub-quick-import-statement"
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#4B6BFB]" />
              <span>Importar Extrato CSV/OFX</span>
            </button>
            {primaryAccountId && (
              <button
                type="button"
                onClick={() => {
                  setReconcilingAccountId(primaryAccountId);
                  openSubModule('operations', 'budgets_rollover');
                }}
                data-testid="hub-quick-reconcile"
                className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5 text-[var(--text-emerald)]" />
                <span>Calibrar Saldo Real</span>
              </button>
            )}
          </>
        )}

        {activeSuperTab === 'wealth' && (
          <>
            <button
              type="button"
              onClick={() => openSubModule('wealth', 'pots')}
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Vault className="w-3.5 h-3.5 text-[var(--text-marigold)]" />
              <span>Abrir os 3 Potes</span>
            </button>
            <button
              type="button"
              onClick={() => setClosingRitualOpen(true)}
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Coffee className="w-3.5 h-3.5 text-[var(--text-marigold)]" />
              <span>Ritual do Café</span>
              {snapshot.closingEligibility.isWindowOpen && (
                <span className="px-2 py-0.5 rounded-full bg-[#10B981]/18 text-[#047857] dark:text-[#34D399] text-[10px] font-bold">
                  Janela Aberta
                </span>
              )}
            </button>
          </>
        )}

        {activeSuperTab === 'strategy' && (
          <>
            <button
              type="button"
              onClick={() => setClosingRitualOpen(true)}
              data-testid="hub-quick-closing-ritual"
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Coffee className="w-3.5 h-3.5 text-[#8B5CF6]" />
              <span>Ritual do Café</span>
              {snapshot.closingEligibility.isWindowOpen && (
                <span className="px-2 py-0.5 rounded-full bg-[#10B981]/18 text-[#047857] dark:text-[#34D399] text-[10px] font-bold">
                  Janela Aberta
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setWhatIfDrawerOpen(true)}
              data-testid="hub-quick-whatif"
              className="min-h-[40px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[var(--text-emerald)]" />
              <span>Abrir Sandbox &ldquo;E Se?&rdquo;</span>
            </button>
          </>
        )}
      </footer>
    </section>
  );
};
