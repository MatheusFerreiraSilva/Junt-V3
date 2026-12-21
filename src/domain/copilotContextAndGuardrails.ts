/**
 * Núcleo puro do Copiloto Juntô — Contexto Sanitizado, Voz Oficial & Guardrails CVM (Etapa V2-35).
 *
 * REGRAS INVIOLÁVEIS:
 * - Zero React, zero DOM, zero chamadas de rede.
 * - Zero PII: nunca inclui nomes de pessoas, CPF, e-mail, telefone, IDs ou notas livres.
 * - Zero vazamento de `__fire_whatif_` ou `__whatif_`.
 * - Isolamento estrito de `ProfileMode`: termos médicos só existem quando `profileMode === 'medical_shift'`.
 * - Conformidade CVM: nunca recomenda compra/venda de ativos; sempre anexa nota educativa quando aplicável.
 */

import {
  computeCheckInZenStatus,
  computeOwnerFilteredPillarView,
} from './firePortfolioViewHelpers';
import { buildFreedomScreenViewModel } from './fireFreedomViewHelpers';
import type {
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  ProfileMode,
} from '../types/finance';
import {
  FIRE_WHATIF_ID_PREFIX,
  type Bps,
  type Cents,
  type FirePortfolioState,
  type FireTaxCollectionMode,
} from '../types/fire';
import { formatBRL } from '../utils/currency';

export type CopilotDestinationHint =
  | 'cockpit'
  | 'flow_budgets'
  | 'credit'
  | 'medical'
  | 'wealth_pots'
  | 'fire_portfolio'
  | 'fire_freedom'
  | 'couple'
  | 'open_omni'
  | 'copy_whatsapp';

export interface CopilotQuickActionSpec {
  id: string;
  label: string;
  destination: CopilotDestinationHint;
}

export interface CopilotPillarSummary {
  label: string;
  ticker: string;
  balanceCents: Cents;
  currentWeightBps: Bps;
  targetWeightBps: Bps;
  driftBps: Bps;
  taxMode: FireTaxCollectionMode;
}

export interface CopilotFinancialSnapshot {
  monthKey: string;
  profileMode: ProfileMode;
  isSolo: boolean;
  safeToSpendCents: Cents;
  dailySafeQuotaCents: Cents;
  daysRemainingInMonth: number;
  availableIncomeCents: Cents;
  protectedCommitmentsCents: Cents;
  deficitCents: Cents;
  foodPacingRatioPercent: number;
  foodPacingStatus: 'healthy' | 'attention' | 'critical';
  creditInvoiceTotalCents: Cents;
  creditCapPercent: number;
  creditCurrentCommitmentPercent: number;
  creditScore: number;
  shieldBalanceCents: Cents;
  shieldTargetCents: Cents;
  shieldedMonths: number;
  dreamsBalanceCents: Cents;
  freedomPotBalanceCents: Cents;
  coupleSettlementCents: Cents;
  coupleNeedsSettlement: boolean;
  medical?: {
    receivedNetCents: Cents;
    pendingNetCents: Cents;
    taxVaultLockedCents: Cents;
    breakEvenReached: boolean;
    minimumShiftsPerMonth: number;
    completedOrPaidShiftsCount: number;
  };
  fire: {
    isFireEnabled: boolean;
    portfolioTotalCents: Cents;
    portfolioCostBasisCents: Cents;
    portfolioGainLossCents: Cents;
    swrBps: Bps;
    realReturnBps: Bps;
    inflationBps: Bps;
    monthlyTargetSpendCents: Cents;
    fireNumberCents: Cents;
    unlockedMonthlyIncomeCents: Cents;
    progressBps: Bps;
    monthsToTarget: number | null;
    isCoastReached: boolean;
    isCheckInDue: boolean;
    overBandPillarsCount: number;
    overBandTickers: string[];
    pillars: CopilotPillarSummary[];
  };
}

export interface CopilotAuditResult {
  text: string;
  hadInvestmentGuardrailNotice: boolean;
}

export interface CopilotLocalFallbackReply {
  replyText: string;
  mode: 'offline_local';
  hadInvestmentGuardrailNotice: boolean;
  suggestedActions: CopilotQuickActionSpec[];
}

const CVM_EDUCATIONAL_NOTICE =
  'Nota educativa (CVM): o Juntô organiza números para estudo e planejamento pessoal — não recomenda compra, venda ou troca de ativos.';

const INVESTMENT_ADVICE_REGEX =
  /\b(etf|etfs|wrld11|imab11|b5p211|divo11|a[cç][aã]o|a[cç][oõ]es|fii|fiis|fundo|investir em|comprar|vender|recomenda[cç][aã]o|qual ativo|onde aplicar|carteira ideal)\b/i;

const INTERNAL_TOKEN_REGEX =
  /\b(__fire_whatif_[a-zA-Z0-9_-]*|__whatif_[a-zA-Z0-9_-]*|safeToSpendCents|costBasisCents|currentBalanceCents|monthlyTargetSpendCents|medical_shift|couple_standard|college_mode|individual_solo|clean_slate)\b/g;

function cleanNonNegInt(value: number): Cents {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const rounded = Math.round(value);
  return rounded <= 0 || Object.is(rounded, -0) ? 0 : rounded;
}

function cleanInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return rounded === 0 || Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Monta um snapshot numérico mínimo e estritamente livre de PII ou cenários de simulação.
 */
export function buildCopilotFinancialSnapshot(
  state: DomainSnapshotInput,
  fireState: FirePortfolioState | undefined,
  snapshot: FullAppDomainSnapshot,
  nowIso = '2026-12-20T12:00:00.000Z',
): CopilotFinancialSnapshot {
  const profileMode = state.household.profileMode;
  const isSolo = profileMode === 'individual_solo';
  const { safeToSpend, foodPacing } = snapshot.cockpit;
  const { tripartiteSummary, capHorizon, creditScore } = snapshot.credit;
  const { shieldStatus } = snapshot.wealth;
  const { equalization } = snapshot.couple;

  const safeFireState = fireState
    ? {
        ...fireState,
        pillars: fireState.pillars.filter(
          (p) => p.isActive && !p.id.startsWith(FIRE_WHATIF_ID_PREFIX),
        ),
        annualSnapshots: fireState.annualSnapshots.filter(
          (s) => !s.id.startsWith(FIRE_WHATIF_ID_PREFIX),
        ),
      }
    : undefined;

  let fireBlock: CopilotFinancialSnapshot['fire'] = {
    isFireEnabled: false,
    portfolioTotalCents: 0,
    portfolioCostBasisCents: 0,
    portfolioGainLossCents: 0,
    swrBps: 400,
    realReturnBps: 500,
    inflationBps: 450,
    monthlyTargetSpendCents: 0,
    fireNumberCents: 0,
    unlockedMonthlyIncomeCents: 0,
    progressBps: 0,
    monthsToTarget: null,
    isCoastReached: false,
    isCheckInDue: false,
    overBandPillarsCount: 0,
    overBandTickers: [],
    pillars: [],
  };

  if (safeFireState) {
    const portfolioView = computeOwnerFilteredPillarView(safeFireState.pillars, 'joint');
    const freedomVm = buildFreedomScreenViewModel(safeFireState, nowIso);
    const checkIn = computeCheckInZenStatus(safeFireState.settings, nowIso);
    const tol = Math.max(50, cleanInt(safeFireState.settings.rebalanceBandBps) || 500);
    const overBandItems = portfolioView.hasAnyBalance
      ? portfolioView.items.filter((row) => Math.abs(row.driftBps) > tol)
      : [];

    fireBlock = {
      isFireEnabled: Boolean(safeFireState.isEnabled),
      portfolioTotalCents: cleanNonNegInt(portfolioView.totalBalanceCents),
      portfolioCostBasisCents: cleanNonNegInt(portfolioView.totalCostBasisCents),
      portfolioGainLossCents: cleanInt(portfolioView.totalGainLossCents),
      swrBps: cleanNonNegInt(freedomVm.swrBps) || 400,
      realReturnBps: cleanInt(safeFireState.settings.realReturnBps),
      inflationBps: cleanInt(safeFireState.settings.inflationBps),
      monthlyTargetSpendCents: cleanNonNegInt(freedomVm.targetMonthlySpendCents),
      fireNumberCents: cleanNonNegInt(freedomVm.targetFireNumberCents),
      unlockedMonthlyIncomeCents: cleanNonNegInt(freedomVm.unlockedMonthlyIncomeCents),
      progressBps: cleanNonNegInt(freedomVm.progressBps),
      monthsToTarget: freedomVm.summary.simulation.monthsToTarget,
      isCoastReached: Boolean(freedomVm.summary.coastTarget.isCoastReached),
      isCheckInDue: checkIn.state === 'due_now',
      overBandPillarsCount: overBandItems.length,
      overBandTickers: overBandItems.map((i) => i.pillar.ticker),
      pillars: portfolioView.items.map((row) => ({
        label: row.pillar.displayName,
        ticker: row.pillar.ticker,
        balanceCents: cleanNonNegInt(row.balanceCents),
        currentWeightBps: cleanNonNegInt(row.currentWeightBps),
        targetWeightBps: cleanNonNegInt(row.targetWeightBps),
        driftBps: cleanInt(row.driftBps),
        taxMode: row.pillar.taxRegime.collectionMode,
      })),
    };
  }

  return {
    monthKey: safeToSpend.monthKey,
    profileMode,
    isSolo,
    safeToSpendCents: cleanNonNegInt(safeToSpend.safeToSpendCents),
    dailySafeQuotaCents: cleanNonNegInt(safeToSpend.dailySafeQuotaCents),
    daysRemainingInMonth: Math.max(1, cleanInt(safeToSpend.daysRemainingInMonth)),
    availableIncomeCents: cleanNonNegInt(safeToSpend.availableIncomeCents),
    protectedCommitmentsCents: cleanNonNegInt(safeToSpend.protectedCommitmentsCents),
    deficitCents: cleanNonNegInt(safeToSpend.deficitCents),
    foodPacingRatioPercent: cleanNonNegInt(Math.round(foodPacing.pacingRatio * 100)),
    foodPacingStatus: foodPacing.status,
    creditInvoiceTotalCents: cleanNonNegInt(tripartiteSummary.totalInvoiceCents),
    creditCapPercent: cleanNonNegInt(capHorizon.installmentCapPercent),
    creditCurrentCommitmentPercent: cleanNonNegInt(
      Math.round(capHorizon.currentCommitmentPercent),
    ),
    creditScore: cleanNonNegInt(creditScore.score),
    shieldBalanceCents: cleanNonNegInt(shieldStatus.shieldBalanceCents),
    shieldTargetCents: cleanNonNegInt(shieldStatus.targetShieldCents),
    shieldedMonths: Number.isFinite(shieldStatus.shieldedMonths)
      ? Math.max(0, Math.round(shieldStatus.shieldedMonths * 10) / 10)
      : 0,
    dreamsBalanceCents: cleanNonNegInt(shieldStatus.dreamsBalanceCents),
    freedomPotBalanceCents: cleanNonNegInt(shieldStatus.freedomBalanceCents),
    coupleSettlementCents: isSolo ? 0 : cleanNonNegInt(equalization.settlementAmountCents),
    coupleNeedsSettlement: !isSolo && cleanNonNegInt(equalization.settlementAmountCents) > 0,
    ...(profileMode === 'medical_shift'
      ? {
          medical: {
            receivedNetCents: cleanNonNegInt(snapshot.medical.shiftsSummary.receivedNetCents),
            pendingNetCents: cleanNonNegInt(snapshot.medical.shiftsSummary.pendingNetCents),
            taxVaultLockedCents: cleanNonNegInt(snapshot.medical.taxReserveVaultCents),
            breakEvenReached: Boolean(snapshot.medical.careerBreakEven.isBreakEvenReached),
            minimumShiftsPerMonth: cleanNonNegInt(
              snapshot.medical.careerBreakEven.minimumShiftsPerMonth,
            ),
            completedOrPaidShiftsCount: cleanNonNegInt(
              snapshot.medical.careerBreakEven.completedOrPaidShiftsCount,
            ),
          },
        }
      : {}),
    fire: fireBlock,
  };
}

/**
 * Monta o prompt oficial do Copiloto Juntô (Protocolo Refino + guardrails CVM).
 * Nunca inclui PII nem termos médicos fora de `medical_shift`.
 */
export function buildOfficialJuntoSystemPrompt(
  cleanSnapshot: CopilotFinancialSnapshot,
): string {
  const lines = [
    'Você é o Copiloto Juntô (sempre grafado com acento circunflexo: Juntô).',
    'Tom: micro-elegância calma, objetiva, acolhedora e sem culpa (zero jargão técnico).',
    'Regra CVM obrigatória: nunca recomende compra, venda ou troca de ativos/ETFs. Explique apenas organização educativa e números do próprio usuário.',
    'Nunca invente saldos, não cite nomes pessoais nem rascunhos de simulação.',
    `Resumo agregado do mês (${cleanSnapshot.monthKey}):`,
    `- Livre Hoje: ${formatBRL(cleanSnapshot.safeToSpendCents)} (cota ${formatBRL(cleanSnapshot.dailySafeQuotaCents)}/dia por ${cleanSnapshot.daysRemainingInMonth} dias)`,
    `- Entradas disponíveis: ${formatBRL(cleanSnapshot.availableIncomeCents)} | Compromissos protegidos: ${formatBRL(cleanSnapshot.protectedCommitmentsCents)}`,
    `- Fatura atual: ${formatBRL(cleanSnapshot.creditInvoiceTotalCents)} | Teto de parcelas: ${cleanSnapshot.creditCurrentCommitmentPercent}% / ${cleanSnapshot.creditCapPercent}%`,
    `- Escudo da casa: ${formatBRL(cleanSnapshot.shieldBalanceCents)} de ${formatBRL(cleanSnapshot.shieldTargetCents)} (${cleanSnapshot.shieldedMonths.toFixed(1).replace('.', ',')} meses)`,
    `- Sonhos: ${formatBRL(cleanSnapshot.dreamsBalanceCents)} | Liberdade (pote): ${formatBRL(cleanSnapshot.freedomPotBalanceCents)}`,
  ];

  if (!cleanSnapshot.isSolo) {
    lines.push(
      cleanSnapshot.coupleNeedsSettlement
        ? `- Acerto do casal pendente: ${formatBRL(cleanSnapshot.coupleSettlementCents)}`
        : '- Acerto do casal: tudo em dia este mês',
    );
  }

  if (cleanSnapshot.fire.isFireEnabled) {
    lines.push(
      `- Carteira longo prazo: ${formatBRL(cleanSnapshot.fire.portfolioTotalCents)} | Aportado: ${formatBRL(cleanSnapshot.fire.portfolioCostBasisCents)}`,
      `- Liberdade: meta ${formatBRL(cleanSnapshot.fire.fireNumberCents)} | renda já desbloqueada ${formatBRL(cleanSnapshot.fire.unlockedMonthlyIncomeCents)}/mês`,
    );
  }

  if (cleanSnapshot.medical) {
    lines.push(
      `- Plantões recebidos (líquido): ${formatBRL(cleanSnapshot.medical.receivedNetCents)} | A receber: ${formatBRL(cleanSnapshot.medical.pendingNetCents)} | Impostos separados: ${formatBRL(cleanSnapshot.medical.taxVaultLockedCents)}`,
    );
  }

  return lines.join('\n');
}

/**
 * Normaliza grafia "Juntô" sem corromper expressões como "junto com", "junto a" ou "junto de".
 * Remove tokens internos e anexa aviso educativo CVM quando houver conteúdo de investimento.
 */
export function sanitizeAndAuditCopilotReply(rawText: string): CopilotAuditResult {
  let cleaned = (rawText ?? '').replace(INTERNAL_TOKEN_REGEX, '').replace(/\s{2,}/g, ' ').trim();

  // Normaliza "Junto" isolado (marca) para "Juntô", preservando locuções como "junto com", "junto a", "junto de"
  cleaned = cleaned.replace(
    /\bJunto\b(?!\s+(?:com|a|ao|à|de|do|da|dos|das|disso|disto|dele|dela|no|na|nos|nas)\b)/g,
    'Juntô',
  );

  const needsCvmNotice = INVESTMENT_ADVICE_REGEX.test(cleaned);
  if (needsCvmNotice && !/cvm/i.test(cleaned)) {
    cleaned = `${cleaned}\n\n${CVM_EDUCATIONAL_NOTICE}`;
  }

  return {
    text: cleaned,
    hadInvestmentGuardrailNotice: needsCvmNotice || /cvm/i.test(cleaned),
  };
}

export function detectCopilotIntent(
  question: string,
): 'investment_cvm' | 'safe_to_spend' | 'credit' | 'shield' | 'freedom' | 'couple' | 'medical' | 'general' {
  const q = (question ?? '').toLowerCase();
  if (INVESTMENT_ADVICE_REGEX.test(q)) return 'investment_cvm';
  if (/plant[aã]o|hospital|imposto.*m[eé]dic|fator\s*r/.test(q)) return 'medical';
  if (/liberdade|fire|aposent|independ[eê]ncia|coast/.test(q)) return 'freedom';
  if (/cart[aã]o|fatura|parcela|cr[eé]dito|teto/.test(q)) return 'credit';
  if (/escudo|emerg[eê]ncia|reserva|pote/.test(q)) return 'shield';
  if (/casal|acerto|rateio|divis[aã]o|whatsapp/.test(q)) return 'couple';
  if (/livre|gastar hoje|cota|sobra|m[eê]s|ritmo/.test(q)) return 'safe_to_spend';
  return 'general';
}

/**
 * Gera de 4 a 5 perguntas rápidas contextuais respeitando isolamento de `ProfileMode`.
 */
export function buildContextualQuickPrompts(
  cleanSnapshot: CopilotFinancialSnapshot,
): string[] {
  const chips: string[] = [
    'Quanto posso gastar hoje com tranquilidade?',
  ];

  if (cleanSnapshot.medical) {
    chips.push('Meus plantões já cobrem custos fixos e impostos?');
  } else if (cleanSnapshot.creditCurrentCommitmentPercent >= Math.max(15, cleanSnapshot.creditCapPercent - 5)) {
    chips.push('Minhas parcelas estão perto do teto este mês?');
  } else {
    chips.push('Minha fatura está num ritmo saudável?');
  }

  if (cleanSnapshot.shieldBalanceCents < cleanSnapshot.shieldTargetCents) {
    chips.push('Como está o meu Escudo da casa hoje?');
  } else {
    chips.push('Como estão distribuídos os meus 3 potes?');
  }

  if (cleanSnapshot.fire.isFireEnabled) {
    chips.push('Quanto falta para a minha Liberdade hoje?');
  } else if (!cleanSnapshot.isSolo) {
    chips.push('Como está o acerto do casal este mês?');
  } else {
    chips.push('Como funcionam as metas de longo prazo?');
  }

  if (chips.length < 5 && cleanSnapshot.fire.isFireEnabled && cleanSnapshot.fire.overBandPillarsCount > 0) {
    chips.push('Qual pilar está fora da faixa planejada?');
  }

  return chips.slice(0, 5);
}

/**
 * Motor local determinístico offline: responde apenas com agregados do snapshot sanitizado.
 */
export function buildLocalCopilotFallbackReply(
  question: string,
  cleanSnapshot: CopilotFinancialSnapshot,
): CopilotLocalFallbackReply {
  const intent = detectCopilotIntent(question);

  if (intent === 'investment_cvm') {
    const total = formatBRL(cleanSnapshot.fire.portfolioTotalCents);
    const overText =
      cleanSnapshot.fire.overBandPillarsCount > 0
        ? ` No momento, ${cleanSnapshot.fire.overBandPillarsCount} pilar(es) estão fora da faixa planejada (${cleanSnapshot.fire.overBandTickers.join(', ')}).`
        : ' Seus pilares estão dentro da faixa combinada ou aguardando o primeiro lançamento.';
    const raw = `No Juntô, eu não indico qual ETF ou ativo comprar. O que posso mostrar são seus números: sua carteira de longo prazo soma ${total}.${overText} Você pode acompanhar os pesos alvo na aba Carteira.`;
    const audited = sanitizeAndAuditCopilotReply(raw);
    return {
      replyText: audited.text,
      mode: 'offline_local',
      hadInvestmentGuardrailNotice: true,
      suggestedActions: [
        { id: 'act_fire_portfolio', label: 'Abrir Carteira', destination: 'fire_portfolio' },
        { id: 'act_fire_freedom', label: 'Ver Liberdade', destination: 'fire_freedom' },
      ],
    };
  }

  if (intent === 'medical' && cleanSnapshot.medical) {
    const m = cleanSnapshot.medical;
    const status = m.breakEvenReached
      ? 'Você já cobriu os custos fixos da carreira neste mês.'
      : `Faltam alguns plantões para bater o mínimo planejado (${m.completedOrPaidShiftsCount}/${m.minimumShiftsPerMonth}).`;
    const audited = sanitizeAndAuditCopilotReply(
      `No Juntô, você já recebeu ${formatBRL(m.receivedNetCents)} líquidos e tem ${formatBRL(m.pendingNetCents)} a receber. O cofre de impostos reserva ${formatBRL(m.taxVaultLockedCents)}. ${status}`,
    );
    return {
      replyText: audited.text,
      mode: 'offline_local',
      hadInvestmentGuardrailNotice: audited.hadInvestmentGuardrailNotice,
      suggestedActions: [
        { id: 'act_medical', label: 'Abrir Plantões', destination: 'medical' },
        { id: 'act_cockpit', label: 'Ver Cockpit', destination: 'cockpit' },
      ],
    };
  }

  if (intent === 'freedom') {
    const f = cleanSnapshot.fire;
    const pct = (f.progressBps / 100).toFixed(1).replace('.', ',');
    const raw = f.isFireEnabled
      ? `Na sua Liberdade do Juntô, o saldo atual é ${formatBRL(f.portfolioTotalCents)} para uma meta de ${formatBRL(f.fireNumberCents)} (${pct}% concluído). Isso já destrava cerca de ${formatBRL(f.unlockedMonthlyIncomeCents)}/mês na regra atual.`
      : `Sua Liberdade ainda está aguardando ativação. Hoje o pote de longo prazo nos 3 Potes soma ${formatBRL(cleanSnapshot.freedomPotBalanceCents)}. Você pode ativar a visualização em Patrimônio → Liberdade quando quiser.`;
    const audited = sanitizeAndAuditCopilotReply(raw);
    return {
      replyText: audited.text,
      mode: 'offline_local',
      hadInvestmentGuardrailNotice: audited.hadInvestmentGuardrailNotice,
      suggestedActions: [
        { id: 'act_freedom', label: 'Ver Liberdade', destination: 'fire_freedom' },
        { id: 'act_portfolio', label: 'Abrir Carteira', destination: 'fire_portfolio' },
      ],
    };
  }

  if (intent === 'credit') {
    const audited = sanitizeAndAuditCopilotReply(
      `Sua fatura atual no Juntô está em ${formatBRL(cleanSnapshot.creditInvoiceTotalCents)}. O comprometimento com parcelas está em ${cleanSnapshot.creditCurrentCommitmentPercent}% frente ao teto de ${cleanSnapshot.creditCapPercent}%. Pontuação de uso: ${cleanSnapshot.creditScore}/100.`,
    );
    return {
      replyText: audited.text,
      mode: 'offline_local',
      hadInvestmentGuardrailNotice: audited.hadInvestmentGuardrailNotice,
      suggestedActions: [
        { id: 'act_credit', label: 'Abrir Cartão', destination: 'credit' },
        { id: 'act_flow', label: 'Ver Orçamentos', destination: 'flow_budgets' },
      ],
    };
  }

  if (intent === 'shield') {
    const audited = sanitizeAndAuditCopilotReply(
      `Seu Escudo da casa soma ${formatBRL(cleanSnapshot.shieldBalanceCents)} de ${formatBRL(cleanSnapshot.shieldTargetCents)} (${cleanSnapshot.shieldedMonths.toFixed(1).replace('.', ',')} meses protegidos). Sonhos somam ${formatBRL(cleanSnapshot.dreamsBalanceCents)} e Liberdade ${formatBRL(cleanSnapshot.freedomPotBalanceCents)}.`,
    );
    return {
      replyText: audited.text,
      mode: 'offline_local',
      hadInvestmentGuardrailNotice: audited.hadInvestmentGuardrailNotice,
      suggestedActions: [
        { id: 'act_wealth', label: 'Ver 3 Potes', destination: 'wealth_pots' },
      ],
    };
  }

  if (intent === 'couple' && !cleanSnapshot.isSolo) {
    const settlementText = cleanSnapshot.coupleNeedsSettlement
      ? `Há um acerto sugerido de ${formatBRL(cleanSnapshot.coupleSettlementCents)} para equilibrar o mês.`
      : 'Tudo em dia entre vocês este mês — nenhum acerto pendente.';
    const audited = sanitizeAndAuditCopilotReply(
      `Resumo do casal no Juntô (${cleanSnapshot.monthKey}): ${settlementText} Livre Hoje: ${formatBRL(cleanSnapshot.safeToSpendCents)}.`,
    );
    return {
      replyText: audited.text,
      mode: 'offline_local',
      hadInvestmentGuardrailNotice: audited.hadInvestmentGuardrailNotice,
      suggestedActions: [
        { id: 'act_couple', label: 'Abrir Casal', destination: 'couple' },
        { id: 'act_wa', label: 'Copiar resumo', destination: 'copy_whatsapp' },
      ],
    };
  }

  const cashText =
    cleanSnapshot.deficitCents > 0
      ? `No Juntô (${cleanSnapshot.monthKey}), o caixa do mês pede atenção leve: faltam ${formatBRL(cleanSnapshot.deficitCents)} para cobrir todos os compromissos previstos.`
      : `No Juntô (${cleanSnapshot.monthKey}), seu Livre Hoje é ${formatBRL(cleanSnapshot.safeToSpendCents)} — o que dá uma cota tranquila de ${formatBRL(cleanSnapshot.dailySafeQuotaCents)}/dia pelos próximos ${cleanSnapshot.daysRemainingInMonth} dias.`;

  const audited = sanitizeAndAuditCopilotReply(
    `${cashText} Compromissos protegidos: ${formatBRL(cleanSnapshot.protectedCommitmentsCents)}.`,
  );
  return {
    replyText: audited.text,
    mode: 'offline_local',
    hadInvestmentGuardrailNotice: audited.hadInvestmentGuardrailNotice,
    suggestedActions: [
      { id: 'act_cockpit', label: 'Ver Cockpit', destination: 'cockpit' },
      { id: 'act_omni', label: 'Lançar com +', destination: 'open_omni' },
    ],
  };
}

/**
 * Texto curto e sem PII pronto para compartilhar resumo no WhatsApp.
 */
export function buildWhatsAppBriefText(
  cleanSnapshot: CopilotFinancialSnapshot,
): string {
  const lines = [
    `Resumo Juntô (${cleanSnapshot.monthKey})`,
    `• Livre Hoje: ${formatBRL(cleanSnapshot.safeToSpendCents)} (${formatBRL(cleanSnapshot.dailySafeQuotaCents)}/dia)`,
    `• Escudo da casa: ${formatBRL(cleanSnapshot.shieldBalanceCents)} (${cleanSnapshot.shieldedMonths.toFixed(1).replace('.', ',')} meses)`,
    `• Fatura atual: ${formatBRL(cleanSnapshot.creditInvoiceTotalCents)}`,
  ];

  if (!cleanSnapshot.isSolo) {
    lines.push(
      cleanSnapshot.coupleNeedsSettlement
        ? `• Acerto pendente: ${formatBRL(cleanSnapshot.coupleSettlementCents)}`
        : '• Acerto do mês: tudo em dia',
    );
  }

  return lines.join('\n');
}
