import { resolveHouseholdPartners } from '../domain/unifiedLedger';
import type {
  DomainSnapshotInput,
  FullAppDomainSnapshot,
  ProfileMode,
} from '../types/finance';
import { formatBRL } from '../utils/currency';

export type AdvisorActionType =
  | 'navigate_cockpit'
  | 'navigate_flow'
  | 'navigate_credit'
  | 'navigate_medical'
  | 'navigate_wealth'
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
  suggestedActions?: AdvisorQuickAction[];
}

export interface AdvisorReply {
  replyText: string;
  source: 'gemini_cloud' | 'local_copilot_engine';
  suggestedActions: AdvisorQuickAction[];
}

type AdvisorIntent =
  | 'safe_to_spend'
  | 'credit_installments'
  | 'medical_shifts'
  | 'budget_overrun'
  | 'shield_wealth'
  | 'couple_split'
  | 'general_health';

const SYSTEM_INSTRUCTION = [
  'Você é o Consultor Juntô, um planejador financeiro empático, objetivo e altamente técnico para casais e médicos plantonistas no Brasil.',
  'Responda sempre em português brasileiro (pt-BR) claro, acolhedor e sem jargões técnicos crus (nunca use nomes internos de variáveis ou camelCase).',
  'REGRA INVIOLÁVEL: Nunca invente valores monetários, percentuais ou metas. Utilize exclusivamente os números fornecidos no dossiê do ciclo atual.',
  'Quando houver déficit ou excesso em alguma área, aponte 1 ou 2 próximos passos práticos usando os recursos do próprio Juntô.',
  'Mantenha respostas concisas (máximo 3 parágrafos curtos ou tópicos diretos).',
].join('\n');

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

export function isGeminiCloudAvailable(): boolean {
  return Boolean(getConfiguredGeminiApiKey());
}

function profileLabel(mode: ProfileMode): string {
  switch (mode) {
    case 'medical_shift':
      return 'Casal Médico / Plantonista';
    case 'college_mode':
      return 'Modo Faculdade';
    case 'individual_solo':
      return 'Individual Solo';
    case 'couple_standard':
    default:
      return 'Casal Padrão';
  }
}

/**
 * Monta dossiê compacto e 100% ancorado no FullAppDomainSnapshot real (zero alucinação).
 */
export function buildFinancialContextPrompt(
  snapshot: FullAppDomainSnapshot,
  state: DomainSnapshotInput,
): string {
  const { cockpit, flowHub, credit, medical, wealth, couple, visibilityFlags } =
    snapshot;
  const { safeToSpend, foodPacing, budgetsReport, fixedBillsSummary } = cockpit;
  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);

  const overruns = budgetsReport.statuses.filter((b) => b.overrunCents > 0);
  const overrunLine =
    overruns.length > 0
      ? overruns
          .map(
            (b) =>
              `${b.categoryName}: gasto ${formatBRL(b.spentCents)} vs teto efetivo ${formatBRL(b.effectiveLimitCents)} (excesso ${formatBRL(b.overrunCents)})`,
          )
          .join('; ')
      : 'Nenhuma categoria estourou o orçamento neste ciclo.';

  const lines: string[] = [
    `ESPAÇO: ${state.household.name} | Perfil: ${profileLabel(state.household.profileMode)} | Nível: ${state.household.experienceTier === 'advanced' ? 'Avançado' : 'Essencial'} | Competência: ${safeToSpend.monthKey} | Visão ativa: ${snapshot.effectiveScope}`,
    `PARTICIPANTES: ${partnerA?.name ?? 'Titular'}${!visibilityFlags.showCoupleFeatures || !partnerB ? '' : ` & ${partnerB.name} (Regra: ${state.household.settings.splitRuleMode})`}`,
    `LIQUIDEZ REAL VERIFICÁVEL (Livre Hoje): ${formatBRL(safeToSpend.safeToSpendCents)} | Cota diária sugerida: ${formatBRL(safeToSpend.dailySafeQuotaCents)}/dia (${safeToSpend.daysRemainingInMonth} dias restantes)`,
    `ENTRADAS & PROTEÇÕES: Receitas disponíveis ${formatBRL(safeToSpend.availableIncomeCents)} | Compromissos protegidos ${formatBRL(safeToSpend.protectedCommitmentsCents)} | Reserva de Contas Fixas ${formatBRL(safeToSpend.billReserveVaultCents)} | Contas fixas: ${fixedBillsSummary.paidCount}/${fixedBillsSummary.totalCount} pagas`,
    `RITMO DE ALIMENTAÇÃO/VARIÁVEIS: ${formatBRL(foodPacing.spentCents)} gastos de ${formatBRL(foodPacing.effectiveBudgetCents)} (${foodPacing.percentSpent.toFixed(0)}% do teto em ${foodPacing.percentTimeElapsed.toFixed(0)}% do mês) — ${foodPacing.headline}`,
    `ORÇAMENTOS: ${overrunLine}`,
    `CARTÃO & PARCELAMENTO: Fatura atual ${formatBRL(credit.tripartiteSummary.totalInvoiceCents)} (Antigas ${credit.tripartiteSummary.oldPercent.toFixed(0)}%, Novas ${credit.tripartiteSummary.newPercent.toFixed(0)}%, À vista ${credit.tripartiteSummary.spotPercent.toFixed(0)}%) | Limite disponível ${formatBRL(credit.tripartiteSummary.availableLimitCents)}`,
    `TETO DE PARCELAS (IC): ${credit.capHorizon.currentCommitmentPercent.toFixed(1)}% da renda líquida (teto configurado ${credit.capHorizon.installmentCapPercent}%) | Score de Crédito: ${credit.creditScore.score}/100 (${credit.creditScore.gradeLabel}) | Micro-parcelamentos fragmentados: ${credit.creditScore.fragmentedCount}`,
    `PROTOCOLO X (3 POTES): Escudo Patrimonial ${formatBRL(wealth.shieldStatus.shieldBalanceCents)} (${wealth.shieldStatus.shieldedMonths.toFixed(1)} de ${wealth.shieldStatus.targetMonths} meses — ${wealth.shieldStatus.phaseLabel}) | Sonhos ${formatBRL(wealth.shieldStatus.dreamsBalanceCents)} | Liberdade ${formatBRL(wealth.shieldStatus.freedomBalanceCents)} | Total ${formatBRL(wealth.shieldStatus.totalWealthCents)}`,
    `PENDÊNCIAS DE FLUXO: ${flowHub.pendingTriageCount} em triagem, ${flowHub.possibleDuplicateCount} possíveis duplicidades, Vale de caixa no mês: ${flowHub.calendarCashflow.hasCashValley ? `Sim (menor saldo projetado ${formatBRL(flowHub.calendarCashflow.lowestProjectedBalanceCents)})` : 'Não'}`,
  ];

  if (visibilityFlags.showMedicalModule) {
    lines.push(
      `MÓDULO MÉDICO: ${medical.shiftsSummary.totalShiftsCount} plantões no mês | Recebido líquido ${formatBRL(medical.shiftsSummary.receivedNetCents)} | Em trânsito a receber ${formatBRL(medical.emTransitoCents)} | Cofre de Impostos bloqueado ${formatBRL(medical.taxReserveVaultCents)} | Break-Even custos carreira: ${medical.careerBreakEven.minimumShiftsPerMonth} plantões/mês (feitos/pagos: ${medical.careerBreakEven.completedOrPaidShiftsCount})`,
    );
  }

  if (visibilityFlags.showCoupleFeatures) {
    const eq = couple.equalization;
    const debtor =
      eq.debtorRole === 'partnerA'
        ? partnerA?.name ?? 'Parceiro A'
        : eq.debtorRole === 'partnerB'
          ? partnerB?.name ?? 'Parceiro B'
          : null;
    const creditor =
      eq.creditorRole === 'partnerA'
        ? partnerA?.name ?? 'Parceiro A'
        : eq.creditorRole === 'partnerB'
          ? partnerB?.name ?? 'Parceiro B'
          : null;
    lines.push(
      eq.transferAmountCents > 0 && debtor && creditor
        ? `EQUALIZAÇÃO DO CASAL: Despesas compartilhadas ${formatBRL(eq.totalSharedCents)} | Acerto sugerido: ${debtor} transfere ${formatBRL(eq.transferAmountCents)} para ${creditor}`
        : `EQUALIZAÇÃO DO CASAL: Despesas compartilhadas ${formatBRL(eq.totalSharedCents)} | Casal equalizado neste mês (diferença zero).`,
    );
  }

  return lines.join('\n');
}

function normalizeQuestion(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function detectAdvisorIntent(question: string): AdvisorIntent {
  const norm = normalizeQuestion(question);

  if (
    /\b(plantao|plantoes|hospital|imposto|tributo|cofre|glosa|carreira|crm|break)\b/.test(
      norm,
    )
  ) {
    return 'medical_shifts';
  }
  if (
    /\b(fatura|cartao|parcela|parcelas|parcelar|teto|vpl|score|limite|carne|fragmenta)\b/.test(
      norm,
    )
  ) {
    return 'credit_installments';
  }
  if (
    /\b(casal|acerto|equaliza|rateio|divisao|combinado|whatsapp|parceir)\b/.test(
      norm,
    )
  ) {
    return 'couple_split';
  }
  if (
    /\b(orcamento|alimentacao|mercado|comida|ritmo|pacing|estour|remanej)\b/.test(
      norm,
    )
  ) {
    return 'budget_overrun';
  }
  if (
    /\b(escudo|reserva|pote|potes|sonho|liberdade|protocolo|patrimonio|windfall|invest)\b/.test(
      norm,
    )
  ) {
    return 'shield_wealth';
  }
  if (
    /\b(livre|gastar|hoje|posso|cota|sobra|liquidez|saldo|caixa)\b/.test(norm)
  ) {
    return 'safe_to_spend';
  }

  return 'general_health';
}

function buildSuggestedActionsForIntent(
  intent: AdvisorIntent,
  snapshot: FullAppDomainSnapshot,
): AdvisorQuickAction[] {
  const { visibilityFlags } = snapshot;

  switch (intent) {
    case 'credit_installments':
      return [
        {
          id: 'act_credit',
          label: 'Abrir Raio-X do Cartão',
          actionType: 'navigate_credit',
        },
        {
          id: 'act_omni_inst',
          label: 'Lançar ou Simular Compra',
          actionType: 'open_omni',
        },
      ];
    case 'medical_shifts':
      return visibilityFlags.showMedicalModule
        ? [
            {
              id: 'act_med',
              label: 'Abrir Painel de Plantões',
              actionType: 'navigate_medical',
            },
            {
              id: 'act_omni_shift',
              label: 'Registrar Plantão (+)',
              actionType: 'open_omni',
            },
          ]
        : [
            {
              id: 'act_cockpit',
              label: 'Ver Liquidez no Cockpit',
              actionType: 'navigate_cockpit',
            },
          ];
    case 'budget_overrun':
      return [
        {
          id: 'act_flow_budgets',
          label: 'Ajustar Orçamentos no Fluxo',
          actionType: 'navigate_flow',
        },
        {
          id: 'act_import',
          label: 'Importar Extrato CSV/OFX',
          actionType: 'open_import',
        },
      ];
    case 'shield_wealth':
      return [
        {
          id: 'act_wealth',
          label: 'Abrir 3 Potes (Protocolo X)',
          actionType: 'navigate_wealth',
        },
        {
          id: 'act_cockpit_s',
          label: 'Ver Cockpit',
          actionType: 'navigate_cockpit',
        },
      ];
    case 'couple_split':
      return visibilityFlags.showCoupleFeatures
        ? [
            {
              id: 'act_couple',
              label: 'Ver Acerto do Casal',
              actionType: 'navigate_couple',
            },
            {
              id: 'act_wpp',
              label: 'Copiar Resumo WhatsApp',
              actionType: 'copy_whatsapp',
            },
          ]
        : [
            {
              id: 'act_couple_solo',
              label: 'Abrir Meu Espaço & Ajustes',
              actionType: 'navigate_couple',
            },
          ];
    case 'safe_to_spend':
    case 'general_health':
    default:
      return [
        {
          id: 'act_cockpit_gen',
          label: 'Ir para o Cockpit',
          actionType: 'navigate_cockpit',
        },
        {
          id: 'act_flow_gen',
          label: 'Abrir Fluxo & Calendário',
          actionType: 'navigate_flow',
        },
        {
          id: 'act_omni_gen',
          label: 'Novo Lançamento (+)',
          actionType: 'open_omni',
        },
      ];
  }
}

/**
 * Motor determinístico offline: responde perguntas com números exatos do snapshot sem depender de rede ou API Key.
 */
export function buildLocalDeterministicAdvisorReply(
  question: string,
  snapshot: FullAppDomainSnapshot,
  state: DomainSnapshotInput,
): AdvisorReply {
  const intent = detectAdvisorIntent(question);
  const { cockpit, flowHub, credit, medical, wealth, couple, visibilityFlags } =
    snapshot;
  const { safeToSpend, foodPacing, budgetsReport, fixedBillsSummary } = cockpit;
  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);
  const suggestedActions = buildSuggestedActionsForIntent(intent, snapshot);

  if (intent === 'safe_to_spend') {
    const isNegative = safeToSpend.safeToSpendCents <= 0;
    const valleyNote = flowHub.calendarCashflow.hasCashValley
      ? ` Atenção ao calendário: há um vale de caixa previsto com saldo mínimo de ${formatBRL(flowHub.calendarCashflow.lowestProjectedBalanceCents)}.`
      : ' Seu calendário não aponta vales de caixa negativos até o fim do mês.';

    const replyText = isNegative
      ? `Hoje seu Livre para Gastar está em déficit de ${formatBRL(safeToSpend.deficitCents)} após separar ${formatBRL(safeToSpend.protectedCommitmentsCents)} para compromissos protegidos (incluindo ${formatBRL(safeToSpend.billReserveVaultCents)} de contas fixas${safeToSpend.taxReserveVaultCents > 0 ? ` e ${formatBRL(safeToSpend.taxReserveVaultCents)} do cofre de impostos` : ''}). Evite novos gastos não essenciais ou remaneje categorias no Fluxo antes de gastar.${valleyNote}`
      : `Sim, você tem ${formatBRL(safeToSpend.safeToSpendCents)} livres de verdade para gastar neste ciclo (${formatBRL(safeToSpend.dailySafeQuotaCents)}/dia pelos próximos ${safeToSpend.daysRemainingInMonth} dias). Esse valor já desconta ${formatBRL(safeToSpend.protectedCommitmentsCents)} de contas protegidas, ${fixedBillsSummary.paidCount}/${fixedBillsSummary.totalCount} contas fixas encaminhadas e sua fatura atual de ${formatBRL(credit.tripartiteSummary.totalInvoiceCents)}.${valleyNote}`;

    return {
      replyText,
      source: 'local_copilot_engine',
      suggestedActions,
    };
  }

  if (intent === 'credit_installments') {
    const capStatus =
      credit.capHorizon.currentCommitmentPercent >
      credit.capHorizon.installmentCapPercent
        ? `acima do teto combinado de ${credit.capHorizon.installmentCapPercent}%`
        : `dentro do teto saudável de ${credit.capHorizon.installmentCapPercent}%`;
    const fragNote = credit.creditScore.showFragmentationAlert
      ? ` Detectamos ${credit.creditScore.fragmentedCount} micro-parcelamentos fragmentados somando ${formatBRL(credit.creditScore.fragmentationMonthlyNoiseCents)}/mês.`
      : ' Sem alerta de fragmentação de micro-parcelas no momento.';

    const replyText = `Sua fatura atual soma ${formatBRL(credit.tripartiteSummary.totalInvoiceCents)} (${credit.tripartiteSummary.oldPercent.toFixed(0)}% de parcelas antigas, ${credit.tripartiteSummary.newPercent.toFixed(0)}% de novas e ${credit.tripartiteSummary.spotPercent.toFixed(0)}% à vista), com ${formatBRL(credit.tripartiteSummary.availableLimitCents)} de limite livre. O comprometimento com parcelas está em ${credit.capHorizon.currentCommitmentPercent.toFixed(1)}% da renda líquida (${capStatus}), e seu Score de Uso Inteligente marca ${credit.creditScore.score}/100 (${credit.creditScore.gradeLabel}).${fragNote}`;

    return {
      replyText,
      source: 'local_copilot_engine',
      suggestedActions,
    };
  }

  if (intent === 'medical_shifts') {
    if (!visibilityFlags.showMedicalModule) {
      return {
        replyText: `O módulo de plantões médicos está oculto no perfil atual (${profileLabel(state.household.profileMode)}). Se quiser ativar controle de repasses hospitalares, glosas e cofre de impostos PJ, altere para "Médico Plantonista" nos Ajustes do Espaço.`,
        source: 'local_copilot_engine',
        suggestedActions: [
          {
            id: 'act_onboarding_med',
            label: 'Configurar Perfil Médico',
            actionType: 'open_onboarding',
          },
          ...suggestedActions,
        ],
      };
    }

    const breakEvenLine = medical.careerBreakEven.isBreakEvenReached
      ? `Você já superou o ponto de equilíbrio da carreira médica (${medical.careerBreakEven.completedOrPaidShiftsCount} de ${medical.careerBreakEven.minimumShiftsPerMonth} plantões mínimos para cobrir ${formatBRL(medical.careerBreakEven.totalMonthlyCareerCostCents)} de custos fixos).`
      : `Para cobrir ${formatBRL(medical.careerBreakEven.totalMonthlyCareerCostCents)}/mês de custos fixos (CRM, seguro, contabilidade), são necessários ${medical.careerBreakEven.minimumShiftsPerMonth} plantões — você está com ${medical.careerBreakEven.completedOrPaidShiftsCount} realizados/pagos no ciclo.`;

    const replyText = `Neste mês você soma ${medical.shiftsSummary.totalShiftsCount} plantões: ${formatBRL(medical.shiftsSummary.receivedNetCents)} já entraram líquidos no caixa, ${formatBRL(medical.emTransitoCents)} seguem em trânsito a receber (não somados ao Livre Hoje por segurança) e ${formatBRL(medical.taxReserveVaultCents)} estão blindados no Cofre de Impostos. ${breakEvenLine}`;

    return {
      replyText,
      source: 'local_copilot_engine',
      suggestedActions,
    };
  }

  if (intent === 'budget_overrun') {
    const overruns = budgetsReport.statuses.filter((b) => b.overrunCents > 0);
    const overrunMsg =
      overruns.length > 0
        ? `Categorias acima do teto: ${overruns.map((o) => `${o.categoryName} (+${formatBRL(o.overrunCents)})`).join(', ')}. Você pode fazer um remanejamento de 1 clique na aba Orçamentos do Fluxo sem quebrar o teto global.`
        : 'Todas as categorias estão dentro dos tetos efetivos neste mês.';

    const replyText = `Em Alimentação & variáveis, você já usou ${formatBRL(foodPacing.spentCents)} de ${formatBRL(foodPacing.effectiveBudgetCents)} (${foodPacing.percentSpent.toFixed(0)}% do orçamento com ${foodPacing.percentTimeElapsed.toFixed(0)}% do mês decorrido). ${foodPacing.humanMessage} ${overrunMsg}`;

    return {
      replyText,
      source: 'local_copilot_engine',
      suggestedActions,
    };
  }

  if (intent === 'shield_wealth') {
    const priorityMsg = wealth.shieldStatus.isShieldFloorBreached
      ? `Como o Escudo está abaixo de 3 meses essenciais (${wealth.shieldStatus.shieldedMonths.toFixed(1)} meses), o Protocolo X orienta concentrar aportes extraordinários (windfalls) prioritariamente no Pote 1 antes de acelerar Sonhos ou Liberdade.`
      : `Você está na ${wealth.shieldStatus.phaseLabel} (${wealth.shieldStatus.shieldedMonths.toFixed(1)} de ${wealth.shieldStatus.targetMonths} meses protegidos no Pote 1 Escudo).`;

    const replyText = `Seu patrimônio nos 3 Potes totaliza ${formatBRL(wealth.shieldStatus.totalWealthCents)}: ${formatBRL(wealth.shieldStatus.shieldBalanceCents)} no Escudo Patrimonial, ${formatBRL(wealth.shieldStatus.dreamsBalanceCents)} em Sonhos & Metas e ${formatBRL(wealth.shieldStatus.freedomBalanceCents)} no Pote Liberdade. ${priorityMsg}`;

    return {
      replyText,
      source: 'local_copilot_engine',
      suggestedActions,
    };
  }

  if (intent === 'couple_split') {
    if (!visibilityFlags.showCoupleFeatures) {
      return {
        replyText:
          'Você está usando o perfil Individual Solo, então fluxos e divisões de parceiro B ficam ocultos para manter tudo direto ao seu espaço pessoal.',
        source: 'local_copilot_engine',
        suggestedActions,
      };
    }

    const eq = couple.equalization;
    const debtor =
      eq.debtorRole === 'partnerA'
        ? partnerA?.name ?? 'Parceiro A'
        : partnerB?.name ?? 'Parceiro B';
    const creditor =
      eq.creditorRole === 'partnerA'
        ? partnerA?.name ?? 'Parceiro A'
        : partnerB?.name ?? 'Parceiro B';

    const eqText =
      eq.transferAmountCents > 0
        ? `Considerando a regra atual (${state.household.settings.splitRuleMode === 'proportional' ? 'Proporcional à Renda' : state.household.settings.splitRuleMode === '50_50' ? '50/50' : 'Por Categoria'}) sobre ${formatBRL(eq.totalSharedCents)} de despesas compartilhadas, o acerto deste mês é de ${formatBRL(eq.transferAmountCents)} de ${debtor} para ${creditor}.`
        : `As despesas compartilhadas somam ${formatBRL(eq.totalSharedCents)} e vocês estão 100% equalizados neste ciclo — não há transferência pendente.`;

    return {
      replyText: `${eqText} Você também pode copiar o resumo empático pronto para enviar no WhatsApp com 1 clique.`,
      source: 'local_copilot_engine',
      suggestedActions,
    };
  }

  // general_health
  const nextStep =
    safeToSpend.safeToSpendCents <= 0
      ? 'Revise compromissos protegidos e categorias com excesso na tela Fluxo para recuperar margem livre.'
      : flowHub.possibleDuplicateCount > 0 || flowHub.pendingTriageCount > 0
        ? `Existem ${flowHub.pendingTriageCount + flowHub.possibleDuplicateCount} lançamentos aguardando revisão/duplicidade no Extrato Unificado.`
        : `Mantenha sua cota diária perto de ${formatBRL(safeToSpend.dailySafeQuotaCents)}/dia para fechar o mês com folga.`;

  const replyText = `Resumo rápido de ${state.household.name} (${safeToSpend.monthKey}): vocês têm ${formatBRL(safeToSpend.safeToSpendCents)} livres para gastar, fatura de ${formatBRL(credit.tripartiteSummary.totalInvoiceCents)} (teto de parcelas em ${credit.capHorizon.currentCommitmentPercent.toFixed(1)}%) e ${wealth.shieldStatus.shieldedMonths.toFixed(1)} meses blindados no Escudo Patrimonial. ${nextStep}`;

  return {
    replyText,
    source: 'local_copilot_engine',
    suggestedActions,
  };
}

export function getSuggestedQuestionsForProfile(
  profileMode: ProfileMode,
): string[] {
  const base = [
    'Posso gastar hoje sem comprometer as contas?',
    'Minha fatura e teto de parcelas estão saudáveis?',
    'Como está meu Escudo Patrimonial nos 3 Potes?',
  ];

  if (profileMode === 'medical_shift') {
    return [
      'Meus plantões cobrem meus custos fixos e impostos?',
      ...base,
    ];
  }

  if (profileMode === 'couple_standard') {
    return [
      ...base,
      'Quem deve acertar com quem neste mês?',
    ];
  }

  return base;
}

/**
 * Consulta o Consultor Juntô: usa Gemini Flash quando VITE_GEMINI_API_KEY está configurada
 * e sempre garante fallback determinístico offline sobre o snapshot real.
 */
export async function askJuntoAdvisor(params: {
  question: string;
  history: AdvisorChatMessage[];
  snapshot: FullAppDomainSnapshot;
  state: DomainSnapshotInput;
}): Promise<AdvisorReply> {
  const { question, history, snapshot, state } = params;
  const fallback = buildLocalDeterministicAdvisorReply(
    question,
    snapshot,
    state,
  );
  const apiKey = getConfiguredGeminiApiKey();

  if (!apiKey) {
    return fallback;
  }

  const dossier = buildFinancialContextPrompt(snapshot, state);
  const recentHistory = history.slice(-6).map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.text }],
  }));

  try {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 14000);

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
            parts: [
              {
                text: `${SYSTEM_INSTRUCTION}\n\nDOSSIÊ FINANCEIRO REAL DO CICLO ATUAL:\n${dossier}`,
              },
            ],
          },
          contents: [
            ...recentHistory,
            {
              role: 'user',
              parts: [{ text: question }],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 450,
          },
        }),
      },
    );

    globalThis.clearTimeout(timeoutId);

    if (!response.ok) {
      return fallback;
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const replyText =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';

    if (!replyText) {
      return fallback;
    }

    return {
      replyText,
      source: 'gemini_cloud',
      suggestedActions: fallback.suggestedActions,
    };
  } catch {
    return fallback;
  }
}
