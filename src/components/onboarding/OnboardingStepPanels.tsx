import React from 'react';
import {
  CheckCircle2,
  HeartHandshake,
  Moon,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Sun,
  TrendingUp,
  User,
} from 'lucide-react';
import {
  buildOnboardingSummaryLabels,
  type OnboardingDraft,
} from '../../domain/onboardingCinemaLightHelpers';

export interface OnboardingStepPanelsProps {
  draft: OnboardingDraft;
  onPatchDraft: (patch: Partial<OnboardingDraft>) => void;
  onPreviewTheme: (theme: 'light' | 'dark') => void;
}

export const OnboardingStepPanels: React.FC<OnboardingStepPanelsProps> = ({
  draft,
  onPatchDraft,
  onPreviewTheme,
}) => {
  const summary = buildOnboardingSummaryLabels(draft);

  if (draft.step === 'identity') {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="font-editorial text-xl font-bold text-[var(--text-primary)] leading-snug">
            Seu jeito de viver o Juntô
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Escolha o formato inicial. Você muda tudo depois em Ajustes.
          </p>
        </div>

        {/* Solo vs Casal */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onPatchDraft({ isCoupleMode: false })}
            aria-pressed={!draft.isCoupleMode}
            data-testid="onboarding-mode-solo"
            className={`min-h-[78px] rounded-2xl border p-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
              !draft.isCoupleMode
                ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15 shadow-sm'
                : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <User className="w-4 h-4 shrink-0" />
              {!draft.isCoupleMode && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold">Individual (Solo)</p>
              <p
                className={`text-[11px] leading-tight mt-0.5 ${
                  !draft.isCoupleMode
                    ? 'text-[#141518]/80'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Foco 100% nas suas contas
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onPatchDraft({ isCoupleMode: true })}
            aria-pressed={draft.isCoupleMode}
            data-testid="onboarding-mode-couple"
            className={`min-h-[78px] rounded-2xl border p-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
              draft.isCoupleMode
                ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15 shadow-sm'
                : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <HeartHandshake className="w-4 h-4 shrink-0" />
              {draft.isCoupleMode && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold">Casal (Juntô)</p>
              <p
                className={`text-[11px] leading-tight mt-0.5 ${
                  draft.isCoupleMode
                    ? 'text-[#141518]/80'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Rateio justo e metas juntos
              </p>
            </div>
          </button>
        </div>

        {/* Geral vs Carreira Médica */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Foco da rotina
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onPatchDraft({ profileMode: 'general' })}
              aria-pressed={draft.profileMode === 'general'}
              data-testid="onboarding-focus-general"
              className={`min-h-[64px] rounded-2xl border p-3.5 text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                draft.profileMode === 'general'
                  ? 'bg-[var(--pop-cobalt)]/14 border-[var(--pop-cobalt)] text-[var(--text-primary)]'
                  : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs sm:text-sm font-bold">Organização geral</p>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                    Dia a dia leve, contas, cartões e reserva
                  </p>
                </div>
              </div>
              {draft.profileMode === 'general' && (
                <CheckCircle2 className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0 mt-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onPatchDraft({ profileMode: 'medical' })}
              aria-pressed={draft.profileMode === 'medical'}
              data-testid="onboarding-focus-medical"
              className={`min-h-[64px] rounded-2xl border p-3.5 text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                draft.profileMode === 'medical'
                  ? 'bg-[var(--pop-violet)]/14 border-[var(--pop-violet)] text-[var(--text-primary)]'
                  : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <Stethoscope className="w-4 h-4 text-[var(--pop-violet)] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs sm:text-sm font-bold">Carreira médica</p>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                    Ativa controle de plantões, repasses e PJ
                  </p>
                </div>
              </div>
              {draft.profileMode === 'medical' && (
                <CheckCircle2 className="w-4 h-4 text-[var(--pop-violet)] shrink-0 mt-0.5" />
              )}
            </button>
          </div>
        </div>

        {/* Nomes opcionais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Como prefere ser chamado(a)? (opcional)
            </span>
            <input
              type="text"
              maxLength={24}
              value={draft.partnerOneLabel}
              onChange={(e) => onPatchDraft({ partnerOneLabel: e.target.value })}
              placeholder="Ex.: Alex"
              data-testid="onboarding-partner-one-input"
              className="w-full min-h-[44px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65"
            />
          </label>

          {draft.isCoupleMode && (
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Apelido do seu par (opcional)
              </span>
              <input
                type="text"
                maxLength={24}
                value={draft.partnerTwoLabel}
                onChange={(e) => onPatchDraft({ partnerTwoLabel: e.target.value })}
                placeholder="Ex.: Sam"
                data-testid="onboarding-partner-two-input"
                className="w-full min-h-[44px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65"
              />
            </label>
          )}
        </div>
      </div>
    );
  }

  if (draft.step === 'start_mode') {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="font-editorial text-xl font-bold text-[var(--text-primary)] leading-snug">
            Seu ponto de partida
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Comece com tudo zerado ou navegue primeiro por um cenário pronto.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3">
          <button
            type="button"
            onClick={() => onPatchDraft({ startMode: 'clean_slate' })}
            aria-pressed={draft.startMode === 'clean_slate'}
            data-testid="onboarding-start-clean"
            className={`min-h-[88px] rounded-2xl border p-4 text-left transition-colors cursor-pointer flex items-start justify-between gap-3 ${
              draft.startMode === 'clean_slate'
                ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15 shadow-sm'
                : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="space-y-1">
              <p className="text-sm font-bold">Começar do zero (R$ 0,00)</p>
              <p
                className={`text-xs leading-relaxed ${
                  draft.startMode === 'clean_slate'
                    ? 'text-[#141518]/80'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Espaço limpo, pronto para seus primeiros gastos reais ou importação CSV/OFX.
              </p>
            </div>
            {draft.startMode === 'clean_slate' && (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onPatchDraft({ startMode: 'sample_preview' })}
            aria-pressed={draft.startMode === 'sample_preview'}
            data-testid="onboarding-start-sample"
            className={`min-h-[88px] rounded-2xl border p-4 text-left transition-colors cursor-pointer flex items-start justify-between gap-3 ${
              draft.startMode === 'sample_preview'
                ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15 shadow-sm'
                : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="space-y-1">
              <p className="text-sm font-bold">Explorar com dados de exemplo</p>
              <p
                className={`text-xs leading-relaxed ${
                  draft.startMode === 'sample_preview'
                    ? 'text-[#141518]/80'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Ideal para testar gráficos e metas agora. Você pode apagar tudo quando quiser em Ajustes.
              </p>
            </div>
            {draft.startMode === 'sample_preview' && (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            )}
          </button>
        </div>

        <div className="bento-subcard p-3.5 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
          <ShieldCheck className="w-4 h-4 text-[var(--text-emerald)] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Seus dados ficam salvos neste aparelho primeiro. Nenhuma conta bancária é conectada automaticamente.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="font-editorial text-xl font-bold text-[var(--text-primary)] leading-snug">
          Horizonte e clima visual
        </h3>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          Escolha o visual que dá mais paz para olhar seus números.
        </p>
      </div>

      {/* Tema com prévia ao vivo */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            onPatchDraft({ theme: 'light' });
            onPreviewTheme('light');
          }}
          aria-pressed={draft.theme === 'light'}
          data-testid="onboarding-theme-light"
          className={`min-h-[76px] rounded-2xl border p-3.5 text-left transition-colors cursor-pointer space-y-2 ${
            draft.theme === 'light'
              ? 'bg-[#F4F1EA] text-[#141518] border-[#141518]/40 shadow-sm'
              : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <Sun className="w-4 h-4 text-[#B45309] shrink-0" />
            {draft.theme === 'light' && (
              <CheckCircle2 className="w-4 h-4 text-[#141518] shrink-0" />
            )}
          </div>
          <div>
            <p className="text-xs sm:text-sm font-bold">Warm Paper</p>
            <p
              className={`text-[11px] leading-tight ${
                draft.theme === 'light'
                  ? 'text-[#52525B]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Claro editorial
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            onPatchDraft({ theme: 'dark' });
            onPreviewTheme('dark');
          }}
          aria-pressed={draft.theme === 'dark'}
          data-testid="onboarding-theme-dark"
          className={`min-h-[76px] rounded-2xl border p-3.5 text-left transition-colors cursor-pointer space-y-2 ${
            draft.theme === 'dark'
              ? 'bg-[#15171E] text-[#F8FAFC] border-[var(--pop-lime)] shadow-sm'
              : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <Moon className="w-4 h-4 text-[#7C95FF] shrink-0" />
            {draft.theme === 'dark' && (
              <CheckCircle2 className="w-4 h-4 text-[var(--pop-lime)] shrink-0" />
            )}
          </div>
          <div>
            <p className="text-xs sm:text-sm font-bold">Obsidian Studio</p>
            <p
              className={`text-[11px] leading-tight ${
                draft.theme === 'dark'
                  ? 'text-slate-300'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Escuro confortável
            </p>
          </div>
        </button>
      </div>

      {/* Toggle opcional Liberdade / FIRE */}
      <button
        type="button"
        role="switch"
        aria-checked={draft.enableFireModule}
        onClick={() => onPatchDraft({ enableFireModule: !draft.enableFireModule })}
        data-testid="onboarding-fire-toggle"
        className="w-full min-h-[68px] rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[#10B981]/15 text-[var(--text-emerald)] flex items-center justify-center shrink-0 mt-0.5">
            <TrendingUp className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              Ativar módulo Liberdade / FIRE
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
              Opcional para planejar longo prazo e carteira de ETFs. Pode mudar depois.
            </p>
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
            draft.enableFireModule
              ? 'bg-[var(--pop-lime)] text-[#141518]'
              : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          {draft.enableFireModule ? 'Ativo' : 'Opcional'}
        </span>
      </button>

      {/* Resumo de 2 linhas na voz oficial Juntô */}
      <div
        data-testid="onboarding-summary-card"
        className="bento-subcard p-3.5 space-y-1 border-[var(--border-strong)]"
      >
        <p className="text-xs font-bold text-[var(--text-primary)]">
          {summary.headline}
        </p>
        <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] leading-relaxed">
          {summary.subline}
        </p>
      </div>
    </div>
  );
};
