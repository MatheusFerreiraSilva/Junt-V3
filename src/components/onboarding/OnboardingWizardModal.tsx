import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, X } from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import {
  clearOnboardingDraft,
  createDefaultOnboardingDraft,
  estimateOnboardingCompletionSeconds,
  loadOnboardingDraft,
  ONBOARDING_STEPS,
  saveOnboardingDraft,
  validateOnboardingStep,
  type OnboardingDraft,
} from '../../domain/onboardingCinemaLightHelpers';
import { JuntoMascot } from '../shared/JuntoMascot';
import { OnboardingStepPanels } from './OnboardingStepPanels';

export const OnboardingWizardModal: React.FC = () => {
  const { state } = useFinanceData();
  const { isOnboardingOpen, setOnboardingOpen, resolvedTheme, setThemeMode } =
    useFinanceUI();
  const { completeOnboardingSetup } = useFinanceActions();
  const { isFireEnabled, enableFirePortfolio, disableFirePortfolio } =
    useFirePortfolio();

  const [draft, setDraft] = useState<OnboardingDraft>(() => {
    const saved = loadOnboardingDraft();
    if (saved) return saved;
    return createDefaultOnboardingDraft({
      isCoupleMode: state.household.profileMode !== 'individual_solo',
      profileMode: state.household.profileMode,
      themeMode: resolvedTheme,
      enableFireModule: isFireEnabled,
    });
  });

  useEffect(() => {
    if (!isOnboardingOpen) return;
    const saved = loadOnboardingDraft();
    setDraft(
      saved ??
        createDefaultOnboardingDraft({
          isCoupleMode: state.household.profileMode !== 'individual_solo',
          profileMode: state.household.profileMode,
          themeMode: resolvedTheme,
          enableFireModule: isFireEnabled,
        }),
    );
    // Reidrata apenas ao abrir o modal para preservar escolhas em andamento
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnboardingOpen]);

  const patchDraft = useCallback((patch: Partial<OnboardingDraft>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      saveOnboardingDraft(next);
      return next;
    });
  }, []);

  const stepIndex = Math.max(0, ONBOARDING_STEPS.indexOf(draft.step));
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === ONBOARDING_STEPS.length - 1;
  const etaSeconds = estimateOnboardingCompletionSeconds(draft);

  const handleSkip = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('junto_os_onboarding_seen_v1', '1');
      } catch {
        // Ignora indisponibilidade de storage
      }
    }
    saveOnboardingDraft({
      ...draft,
      skippedAtIso: new Date().toISOString(),
    });
    setOnboardingOpen(false);
  }, [draft, setOnboardingOpen]);

  const handleBack = useCallback(() => {
    if (isFirstStep) return;
    const prevStep = ONBOARDING_STEPS[stepIndex - 1] ?? 'identity';
    patchDraft({ step: prevStep });
  }, [isFirstStep, patchDraft, stepIndex]);

  const handleNext = useCallback(() => {
    if (isLastStep) return;
    const nextStep = ONBOARDING_STEPS[stepIndex + 1] ?? 'horizon_theme';
    patchDraft({ step: nextStep });
  }, [isLastStep, patchDraft, stepIndex]);

  const handleFinish = useCallback(() => {
    const validated = validateOnboardingStep(draft);
    const {
      sanitizedDraft,
      resolvedHouseholdName,
      resolvedPartnerOne,
      resolvedPartnerTwo,
      resolvedProfileMode,
      resolvedThemeMode,
    } = validated;

    setThemeMode(resolvedThemeMode);
    if (sanitizedDraft.enableFireModule) {
      enableFirePortfolio();
    } else {
      disableFirePortfolio();
    }

    completeOnboardingSetup({
      profileMode: resolvedProfileMode,
      experienceTier: 'essential',
      householdName: resolvedHouseholdName,
      partnerAName: resolvedPartnerOne,
      partnerBName: resolvedPartnerTwo,
      splitRuleMode: '50_50',
      seedChoice:
        sanitizedDraft.startMode === 'sample_preview' ? 'demo' : 'clean_slate',
    });

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('junto_os_onboarding_seen_v1', '1');
      } catch {
        // Ignora indisponibilidade de storage
      }
    }
    clearOnboardingDraft();
    setOnboardingOpen(false);
  }, [
    completeOnboardingSetup,
    disableFirePortfolio,
    draft,
    enableFirePortfolio,
    setOnboardingOpen,
    setThemeMode,
  ]);

  useEffect(() => {
    if (!isOnboardingOpen || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleSkip();
      } else if (
        event.key === 'Enter' &&
        (event.target as HTMLElement | null)?.tagName !== 'BUTTON'
      ) {
        event.preventDefault();
        if (isLastStep) {
          handleFinish();
        } else {
          handleNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleFinish, handleNext, handleSkip, isLastStep, isOnboardingOpen]);

  if (!isOnboardingOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-cinema-title"
      data-testid="onboarding-wizard-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/68 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden junto-focus-pull-enter">
        {/* Cabeçalho Cinema Light */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <JuntoMascot mood="sun_cheerful" size="sm" animate={false} />
            <div className="min-w-0">
              <h2
                id="onboarding-cinema-title"
                className="font-editorial text-base sm:text-lg font-bold text-[var(--text-primary)] leading-tight"
              >
                Boas-vindas ao Juntô
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] tabular-nums">
                {stepIndex + 1} de {ONBOARDING_STEPS.length} ·{' '}
                <span className="sm:hidden">&lt; 1 min</span>
                <span className="hidden sm:inline">
                  Leva menos de 1 minuto (~{etaSeconds}s)
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={handleSkip}
              data-testid="onboarding-skip-button"
              className="min-h-[44px] px-2.5 sm:px-3 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer whitespace-nowrap"
            >
              <span className="sm:hidden">Pular</span>
              <span className="hidden sm:inline">Pular por enquanto</span>
            </button>
            <button
              type="button"
              onClick={handleSkip}
              aria-label="Fechar configuração inicial"
              className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Progresso ultrafino 3 passos */}
        <div
          className="px-4 sm:px-5 pt-3"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={ONBOARDING_STEPS.length}
          aria-valuenow={stepIndex + 1}
          aria-label={`Etapa ${stepIndex + 1} de ${ONBOARDING_STEPS.length}`}
        >
          <div className="grid grid-cols-3 gap-2">
            {ONBOARDING_STEPS.map((id, idx) => (
              <div
                key={id}
                className={`h-1 rounded-full transition-colors ${
                  idx <= stepIndex
                    ? 'bg-[var(--pop-lime)]'
                    : 'bg-[var(--bg-surface-elevated)]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Corpo do passo */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 sm:py-5">
          <OnboardingStepPanels
            draft={draft}
            onPatchDraft={patchDraft}
            onPreviewTheme={(theme) =>
              setThemeMode(
                theme === 'light' ? 'warm_paper_light' : 'obsidian_dark',
              )
            }
          />
        </div>

        {/* Rodapé com toque >= 44px */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
          {!isFirstStep ? (
            <button
              type="button"
              onClick={handleBack}
              data-testid="onboarding-back-button"
              className="min-h-[44px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs sm:text-sm font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
          ) : (
            <div />
          )}

          {!isLastStep ? (
            <button
              type="button"
              onClick={handleNext}
              data-testid="onboarding-next-button"
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
            >
              <span>Continuar</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              data-testid="onboarding-finish-button"
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Entrar no Juntô</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
