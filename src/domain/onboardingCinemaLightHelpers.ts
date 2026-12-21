import type { ProfileMode, ThemeMode } from '../types/finance';

export const ONBOARDING_DRAFT_STORAGE_KEY = 'junto_onboarding_draft_v1';

export const ONBOARDING_STEPS = [
  'identity',
  'start_mode',
  'horizon_theme',
] as const;

export type OnboardingStepId = (typeof ONBOARDING_STEPS)[number];
export type OnboardingStartMode = 'clean_slate' | 'sample_preview';
export type OnboardingFocusMode = 'general' | 'medical';
export type OnboardingThemeChoice = 'light' | 'dark';

export interface OnboardingDraft {
  step: OnboardingStepId;
  isCoupleMode: boolean;
  profileMode: OnboardingFocusMode;
  partnerOneLabel: string;
  partnerTwoLabel: string;
  startMode: OnboardingStartMode;
  enableFireModule: boolean;
  theme: OnboardingThemeChoice;
  skippedAtIso?: string;
}

export interface OnboardingExistingPrefs {
  isCoupleMode?: boolean;
  profileMode?: ProfileMode;
  themeMode?: ThemeMode;
  enableFireModule?: boolean;
}

export interface OnboardingValidationResult {
  isValid: boolean;
  sanitizedDraft: OnboardingDraft;
  resolvedPartnerOne: string;
  resolvedPartnerTwo?: string;
  resolvedHouseholdName: string;
  resolvedProfileMode: ProfileMode;
  resolvedThemeMode: 'warm_paper_light' | 'obsidian_dark';
}

export interface OnboardingSummaryLabels {
  modeLabel: string;
  focusLabel: string;
  startLabel: string;
  horizonLabel: string;
  themeLabel: string;
  headline: string;
  subline: string;
}

const MAX_LABEL_LENGTH = 24;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripUnsafeText(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LABEL_LENGTH);
}

function mapThemeToChoice(themeMode?: ThemeMode): OnboardingThemeChoice {
  return themeMode === 'warm_paper_light' ? 'light' : 'dark';
}

export function createDefaultOnboardingDraft(
  existingPrefs?: OnboardingExistingPrefs,
): OnboardingDraft {
  const isMedical = existingPrefs?.profileMode === 'medical_shift';
  const isCouple =
    typeof existingPrefs?.isCoupleMode === 'boolean'
      ? existingPrefs.isCoupleMode
      : existingPrefs?.profileMode
        ? existingPrefs.profileMode !== 'individual_solo'
        : false;

  return {
    step: 'identity',
    isCoupleMode: isCouple,
    profileMode: isMedical ? 'medical' : 'general',
    partnerOneLabel: '',
    partnerTwoLabel: '',
    startMode: 'clean_slate',
    enableFireModule: Boolean(existingPrefs?.enableFireModule),
    theme: mapThemeToChoice(existingPrefs?.themeMode),
  };
}

export function validateOnboardingStep(
  draft: OnboardingDraft,
): OnboardingValidationResult {
  const partnerOneClean = stripUnsafeText(draft.partnerOneLabel);
  const partnerTwoClean = draft.isCoupleMode
    ? stripUnsafeText(draft.partnerTwoLabel)
    : '';

  const sanitizedDraft: OnboardingDraft = {
    step: ONBOARDING_STEPS.includes(draft.step) ? draft.step : 'identity',
    isCoupleMode: Boolean(draft.isCoupleMode),
    profileMode: draft.profileMode === 'medical' ? 'medical' : 'general',
    partnerOneLabel: partnerOneClean,
    partnerTwoLabel: partnerTwoClean,
    startMode:
      draft.startMode === 'sample_preview' ? 'sample_preview' : 'clean_slate',
    enableFireModule: Boolean(draft.enableFireModule),
    theme: draft.theme === 'light' ? 'light' : 'dark',
    ...(typeof draft.skippedAtIso === 'string' && draft.skippedAtIso.trim()
      ? { skippedAtIso: draft.skippedAtIso.trim().slice(0, 40) }
      : {}),
  };

  const resolvedPartnerOne = sanitizedDraft.partnerOneLabel || 'Você';
  const resolvedPartnerTwo = sanitizedDraft.isCoupleMode
    ? sanitizedDraft.partnerTwoLabel || 'Seu par'
    : undefined;

  const resolvedHouseholdName = sanitizedDraft.isCoupleMode
    ? `${resolvedPartnerOne} & ${resolvedPartnerTwo}`
    : `Espaço de ${resolvedPartnerOne}`;

  const resolvedProfileMode: ProfileMode =
    sanitizedDraft.profileMode === 'medical'
      ? 'medical_shift'
      : sanitizedDraft.isCoupleMode
        ? 'couple_standard'
        : 'individual_solo';

  const resolvedThemeMode =
    sanitizedDraft.theme === 'light' ? 'warm_paper_light' : 'obsidian_dark';

  return {
    // Nunca bloqueia quem quer avançar rápido ou pular com nomes neutros
    isValid: true,
    sanitizedDraft,
    resolvedPartnerOne,
    resolvedPartnerTwo,
    resolvedHouseholdName,
    resolvedProfileMode,
    resolvedThemeMode,
  };
}

export function estimateOnboardingCompletionSeconds(
  draft: OnboardingDraft,
): number {
  const stepBase =
    draft.step === 'identity' ? 35 : draft.step === 'start_mode' ? 20 : 10;
  const fireExtra = draft.enableFireModule ? 5 : 0;
  const coupleExtra = draft.isCoupleMode ? 5 : 0;
  return Math.min(55, Math.max(10, stepBase + fireExtra + coupleExtra));
}

export function sanitizeOnboardingDraft(raw: unknown): OnboardingDraft {
  const fallback = createDefaultOnboardingDraft();
  if (raw === null || raw === undefined) return fallback;

  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    try {
      parsed = JSON.parse(trimmed, (key, value) => {
        if (FORBIDDEN_KEYS.has(key)) return undefined;
        return value;
      });
    } catch {
      return fallback;
    }
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return fallback;
  }

  const record = parsed as Record<string, unknown>;
  for (const key of FORBIDDEN_KEYS) {
    if (Object.prototype.hasOwnProperty.call(record, key)) {
      return fallback;
    }
  }

  const rawStep = record.step;
  const step: OnboardingStepId =
    typeof rawStep === 'string' &&
    ONBOARDING_STEPS.includes(rawStep as OnboardingStepId)
      ? (rawStep as OnboardingStepId)
      : 'identity';

  const draft: OnboardingDraft = {
    step,
    isCoupleMode: Boolean(record.isCoupleMode),
    profileMode: record.profileMode === 'medical' ? 'medical' : 'general',
    partnerOneLabel: stripUnsafeText(record.partnerOneLabel),
    partnerTwoLabel: stripUnsafeText(record.partnerTwoLabel),
    startMode:
      record.startMode === 'sample_preview' ? 'sample_preview' : 'clean_slate',
    enableFireModule: Boolean(record.enableFireModule),
    theme: record.theme === 'light' ? 'light' : 'dark',
  };

  if (typeof record.skippedAtIso === 'string' && record.skippedAtIso.trim()) {
    draft.skippedAtIso = record.skippedAtIso.trim().slice(0, 40);
  }

  return validateOnboardingStep(draft).sanitizedDraft;
}

export function buildOnboardingSummaryLabels(
  draft: OnboardingDraft,
): OnboardingSummaryLabels {
  const { sanitizedDraft } = validateOnboardingStep(draft);
  const isMedical = sanitizedDraft.profileMode === 'medical';

  const modeLabel = sanitizedDraft.isCoupleMode
    ? 'Casal no Juntô'
    : 'Individual (solo)';

  const focusLabel = isMedical ? 'Carreira médica e plantões' : 'Organização geral';

  const startLabel =
    sanitizedDraft.startMode === 'sample_preview'
      ? 'Explorar com dados de exemplo'
      : 'Começar do zero (R$ 0,00)';

  const horizonLabel = sanitizedDraft.enableFireModule
    ? 'Liberdade e longo prazo ativados'
    : 'Foco no mês agora (Liberdade opcional depois)';

  const themeLabel =
    sanitizedDraft.theme === 'light' ? 'Warm Paper (claro)' : 'Obsidian Studio (escuro)';

  return {
    modeLabel,
    focusLabel,
    startLabel,
    horizonLabel,
    themeLabel,
    headline: `Tudo pronto para entrar no Juntô`,
    subline: isMedical
      ? `${modeLabel} · ${focusLabel} · ${startLabel}. Você muda tudo depois em Ajustes.`
      : `${modeLabel} · ${startLabel} · ${themeLabel}. Você ajusta tudo quando quiser.`,
  };
}

export function loadOnboardingDraft(): OnboardingDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeOnboardingDraft(raw);
  } catch {
    return null;
  }
}

export function saveOnboardingDraft(draft: OnboardingDraft): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = validateOnboardingStep(draft).sanitizedDraft;
    window.localStorage.setItem(
      ONBOARDING_DRAFT_STORAGE_KEY,
      JSON.stringify(clean),
    );
  } catch {
    // Ignora cota cheia ou storage indisponível
  }
}

export function clearOnboardingDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ONBOARDING_DRAFT_STORAGE_KEY);
  } catch {
    // Ignora indisponibilidade de storage
  }
}
