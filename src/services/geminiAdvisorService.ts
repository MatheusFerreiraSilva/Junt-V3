import {
  buildCopilotFinancialSnapshot,
  buildContextualQuickPrompts,
  buildLocalCopilotFallbackReply,
  buildOfficialJuntoSystemPrompt,
  detectCopilotIntent,
  sanitizeAndAuditCopilotReply,
  type CopilotDestinationHint,
  type CopilotFinancialSnapshot,
} from '../domain/copilotContextAndGuardrails';
import type {
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  ProfileMode,
} from '../types/finance';
import type { FirePortfolioState } from '../types/fire';

export type AdvisorActionType =
  | 'navigate_cockpit'
  | 'navigate_flow'
  | 'navigate_credit'
  | 'navigate_medical'
  | 'navigate_wealth'
  | 'navigate_fire_portfolio'
  | 'navigate_fire_freedom'
  | 'navigate_couple'
  | 'open_omni'
  | 'open_import'
  | 'open_onboarding'
  | 'copy_whatsapp';

export interface AdvisorQuickAction {
  id: string;
  label: string;
  actionType: AdvisorActionType;
}

export interface AdvisorChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source?: 'gemini_cloud' | 'local_copilot_engine';
  mode?: 'cloud_gemini' | 'offline_local';
  hadInvestmentGuardrailNotice?: boolean;
  suggestedActions?: AdvisorQuickAction[];
}

export interface AdvisorReply {
  replyText: string;
  source: 'gemini_cloud' | 'local_copilot_engine';
  mode: 'cloud_gemini' | 'offline_local';
  hadInvestmentGuardrailNotice: boolean;
  suggestedActions: AdvisorQuickAction[];
}

export type CopilotChatMessage = AdvisorChatMessage;
export type CopilotReply = AdvisorReply;

const DESTINATION_TO_ACTION: Readonly<Record<CopilotDestinationHint, AdvisorActionType>> = {
  cockpit: 'navigate_cockpit',
  flow_budgets: 'navigate_flow',
  credit: 'navigate_credit',
  medical: 'navigate_medical',
  wealth_pots: 'navigate_wealth',
  fire_portfolio: 'navigate_fire_portfolio',
  fire_freedom: 'navigate_fire_freedom',
  couple: 'navigate_couple',
  open_omni: 'open_omni',
  copy_whatsapp: 'copy_whatsapp',
};

function getConfiguredGeminiApiKey(): string | null {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> })
      .env;
    const raw = env?.VITE_GEMINI_API_KEY?.trim();
    if (
      !raw ||
      raw === 'your_gemini_api_key' ||
      raw === 'MY_GEMINI_API_KEY' ||
      raw.length < 12
    ) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  if (typeof navigator.onLine !== 'boolean') return true;
  return navigator.onLine;
}

export function isGeminiCloudAvailable(): boolean {
  return Boolean(getConfiguredGeminiApiKey()) && isBrowserOnline();
}

export function hasGeminiKeyConfigured(): boolean {
  return Boolean(getConfiguredGeminiApiKey());
}

/**
 * Monta o prompt sanitizado (sem PII e sem `__fire_whatif_` / `__whatif_`) a partir do snapshot real.
 */
export function buildFinancialContextPrompt(
  snapshot: FullAppDomainSnapshot,
  state: DomainSnapshotInput,
  fireState?: FirePortfolioState,
): string {
  const cleanSnapshot = buildCopilotFinancialSnapshot(state, fireState, snapshot);
  return buildOfficialJuntoSystemPrompt(cleanSnapshot);
}

export function detectAdvisorIntent(question: string): string {
  return detectCopilotIntent(question);
}

function mapActions(
  actions: Array<{ id: string; label: string; destination: CopilotDestinationHint }>,
): AdvisorQuickAction[] {
  return actions.map((a) => ({
    id: a.id,
    label: a.label,
    actionType: DESTINATION_TO_ACTION[a.destination] ?? 'navigate_cockpit',
  }));
}

/**
 * Motor determinístico offline: responde com números exatos do snapshot sanitizado.
 */
export function buildLocalDeterministicAdvisorReply(
  question: string,
  snapshot: FullAppDomainSnapshot,
  state: DomainSnapshotInput,
  fireState?: FirePortfolioState,
): AdvisorReply {
  const cleanSnapshot = buildCopilotFinancialSnapshot(state, fireState, snapshot);
  const local = buildLocalCopilotFallbackReply(question, cleanSnapshot);
  return {
    replyText: local.replyText,
    source: 'local_copilot_engine',
    mode: 'offline_local',
    hadInvestmentGuardrailNotice: local.hadInvestmentGuardrailNotice,
    suggestedActions: mapActions(local.suggestedActions),
  };
}

export function getSuggestedQuestionsForSnapshot(
  cleanSnapshot: CopilotFinancialSnapshot,
): string[] {
  return buildContextualQuickPrompts(cleanSnapshot);
}

export function getSuggestedQuestionsForProfile(
  profileMode: ProfileMode,
): string[] {
  const base = [
    'Quanto posso gastar hoje com tranquilidade?',
    'Minha fatura e parcelas estão num ritmo saudável?',
    'Como está o meu Escudo da casa hoje?',
  ];

  if (profileMode === 'medical_shift') {
    return [
      'Meus plantões já cobrem custos fixos e impostos?',
      ...base,
    ];
  }

  if (profileMode === 'couple_standard') {
    return [...base, 'Como está a divisão e o acerto do casal?'];
  }

  return base;
}

/**
 * Ponto de entrada oficial do Copiloto Juntô (Etapa V2-35):
 * - Envia somente agregados sanitizados (zero PII, zero `__fire_whatif_`).
 * - Aplica Voz Oficial (Protocolo Refino) + Guardrail CVM pós-resposta.
 * - Em caso de modo offline, ausência de chave, timeout (12s) ou erro HTTP, faz fallback honesto ao motor local.
 */
export async function askJuntoCopilot(params: {
  question: string;
  history: AdvisorChatMessage[];
  snapshot: FullAppDomainSnapshot;
  state: DomainSnapshotInput;
  fireState?: FirePortfolioState;
}): Promise<AdvisorReply> {
  const { question, history, snapshot, state, fireState } = params;
  const cleanSnapshot = buildCopilotFinancialSnapshot(state, fireState, snapshot);
  const localFallback = buildLocalCopilotFallbackReply(question, cleanSnapshot);

  const fallbackReply: AdvisorReply = {
    replyText: localFallback.replyText,
    source: 'local_copilot_engine',
    mode: 'offline_local',
    hadInvestmentGuardrailNotice: localFallback.hadInvestmentGuardrailNotice,
    suggestedActions: mapActions(localFallback.suggestedActions),
  };

  const apiKey = getConfiguredGeminiApiKey();
  if (!apiKey || !isBrowserOnline()) {
    return fallbackReply;
  }

  const systemPrompt = buildOfficialJuntoSystemPrompt(cleanSnapshot);
  const recentHistory = history.slice(-6).map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.text }],
  }));

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            ...recentHistory,
            {
              role: 'user',
              parts: [{ text: question }],
            },
          ],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 420,
          },
        }),
      },
    );

    if (!response.ok) {
      return fallbackReply;
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawReplyText =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';

    if (!rawReplyText) {
      return fallbackReply;
    }

    const audited = sanitizeAndAuditCopilotReply(rawReplyText);

    return {
      replyText: audited.text,
      source: 'gemini_cloud',
      mode: 'cloud_gemini',
      hadInvestmentGuardrailNotice: audited.hadInvestmentGuardrailNotice,
      suggestedActions: fallbackReply.suggestedActions,
    };
  } catch {
    return fallbackReply;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export async function askJuntoAdvisor(params: {
  question: string;
  history: AdvisorChatMessage[];
  snapshot: FullAppDomainSnapshot;
  state: DomainSnapshotInput;
  fireState?: FirePortfolioState;
}): Promise<AdvisorReply> {
  return askJuntoCopilot(params);
}
