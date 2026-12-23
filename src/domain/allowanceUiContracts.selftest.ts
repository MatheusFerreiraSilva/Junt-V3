/**
 * Suíte #58 — Etapa V3-12:
 * Contratos de UI, Visualização, Formulário & Refino da "Mesada" Opcional (`allowanceViewHelpers.ts`).
 *
 * Zero DOM / jsdom — 100% puro e determinístico em centavos inteiros.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { Transaction } from '../types/finance';
import {
  computeAllowanceMonthlySummary,
  isEligibleAllowanceExpense,
  resolveAllowancePartners,
} from './allowanceEngine';
import {
  ALLOWANCE_DESTINATION_OPTIONS,
  ALLOWANCE_REFINO_COPY,
  buildAllowanceDisplayModel,
  buildAllowanceQuickToggleLabel,
  buildAllowanceSvgBars,
  buildCockpitAllowanceMiniSummary,
  buildInitialAllowanceDraft,
  computeNextMonthKey,
  parseAllowanceConfigDraft,
} from './allowanceViewHelpers';
import { selectFullAppSnapshot } from './domainSelectors';
import { buildFamilyFinancialSnapshot } from './familyFinancialSnapshot';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';

const BANNED_REFINO_TOKENS = [
  'allowanceconfig',
  'allowancepartnerid',
  'surplusbps',
  'partnerweightsbps',
  'partnerfixedtargetscents',
  'carryoverincents',
  'carryoveroutcents',
  'rolloverpolicy',
  'accumulate_capped',
  'return_to_surplus',
  'shortfallcents',
  'overagecents',
  'netsafetospenddeductioncents',
  'creditalreadyreservedoverlapcents',
  'effectivepoolcents',
  'remainingcents',
  'largest remainder',
  'maiores restos',
  'basis points',
  'bps',
  'double-counting',
  'spendingtruth',
  'last-write-wins',
  'acerto de contas',
  'você deve',
  'equalização',
] as const;

function isCleanNumber(n: number): boolean {
  return Number.isFinite(n) && !Object.is(n, -0);
}

export function runAllowanceUiContractsSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (label: string, condition: boolean, detail?: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    }
  };

  const coupleBase = createSeedSnapshot('couple_standard', '2026-12-14');
  const couplePartners = resolveAllowancePartners(coupleBase.household);
  const partnerA = couplePartners[0];
  const partnerB = couplePartners[1];

  const soloBase = {
    ...coupleBase,
    household: {
      ...coupleBase.household,
      profileMode: 'individual_solo' as const,
    },
  };

  // 1. Estados off, loading, error, empty_surplus, ready + shortfall + overage clamp
  {
    const offSum = computeAllowanceMonthlySummary({
      household: coupleBase.household,
      accounts: coupleBase.accounts,
      creditCards: coupleBase.creditCards,
      transactions: coupleBase.transactions,
      installments: coupleBase.installments,
      fixedBills: coupleBase.fixedBills,
      medicalShifts: coupleBase.medicalShifts,
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });

    const offModel = buildAllowanceDisplayModel({
      summary: offSum,
      household: coupleBase.household,
    });
    const loadingModel = buildAllowanceDisplayModel({
      summary: offSum,
      household: coupleBase.household,
      isLoading: true,
    });
    const errorModel = buildAllowanceDisplayModel({
      summary: offSum,
      household: coupleBase.household,
      errorMessage: 'Sem resposta momentânea',
    });

    const cleanSlate = createSeedSnapshot('clean_slate', '2026-12-14');
    const emptySurplusSum = computeAllowanceMonthlySummary({
      household: cleanSlate.household,
      accounts: cleanSlate.accounts,
      creditCards: cleanSlate.creditCards,
      transactions: cleanSlate.transactions,
      installments: cleanSlate.installments,
      fixedBills: cleanSlate.fixedBills,
      medicalShifts: cleanSlate.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const emptySurplusModel = buildAllowanceDisplayModel({
      summary: emptySurplusSum,
      household: cleanSlate.household,
    });

    const overageTx: Transaction = {
      id: 'tx_ui_overage',
      householdId: coupleBase.household.id,
      type: 'expense',
      description: 'Compra pessoal extra',
      amountCents: 18_000,
      date: '2026-12-12',
      monthKey: '2026-12',
      categoryId: 'cat_leisure',
      paymentMethod: 'pix',
      paidByUid: partnerA.uid,
      scope: 'couple',
      isSettled: true,
      triageStatus: 'verified',
      allowancePartnerId: partnerA.uid,
      createdAt: '2026-12-12T10:00:00.000Z',
    };

    const readyShortfallSum = computeAllowanceMonthlySummary({
      household: coupleBase.household,
      accounts: coupleBase.accounts,
      creditCards: coupleBase.creditCards,
      transactions: [...coupleBase.transactions, overageTx],
      installments: coupleBase.installments,
      fixedBills: coupleBase.fixedBills,
      medicalShifts: coupleBase.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal',
        rolloverPolicy: 'accumulate_capped',
        rolloverCapPerPartnerCents: 5_000,
        defaultSurplusDestination: 'shield_p1',
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });

    const hugeShortfallSum = computeAllowanceMonthlySummary({
      household: coupleBase.household,
      accounts: coupleBase.accounts,
      creditCards: coupleBase.creditCards,
      transactions: [...coupleBase.transactions, overageTx],
      installments: coupleBase.installments,
      fixedBills: coupleBase.fixedBills,
      medicalShifts: coupleBase.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: offSum.surplus.availableSurplusCents + 99_900,
        splitMode: 'equal',
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });

    const readyModel = buildAllowanceDisplayModel({
      summary: readyShortfallSum,
      household: coupleBase.household,
    });
    const shortfallModel = buildAllowanceDisplayModel({
      summary: hugeShortfallSum,
      household: coupleBase.household,
    });
    const soloSum = computeAllowanceMonthlySummary({
      household: soloBase.household,
      accounts: soloBase.accounts,
      creditCards: soloBase.creditCards,
      transactions: soloBase.transactions,
      installments: soloBase.installments,
      fixedBills: soloBase.fixedBills,
      medicalShifts: soloBase.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 15_000,
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const soloModel = buildAllowanceDisplayModel({
      summary: soloSum,
      household: soloBase.household,
    });

    const cardA = readyModel.partnerCards.find((p) => p.partnerId === partnerA.uid);

    check(
      '1. buildAllowanceDisplayModel cobre 5 estados, Solo vs Casal, shortfall e barra clamp <= 100%',
      offModel.viewState === 'off' &&
        loadingModel.viewState === 'loading' &&
        errorModel.viewState === 'error' &&
        emptySurplusModel.viewState === 'empty_surplus' &&
        readyModel.viewState === 'ready' &&
        readyModel.partnerCards.length === 2 &&
        soloModel.isSolo &&
        soloModel.partnerCards.length === 1 &&
        soloModel.nextMonthKey === '2027-01' &&
        computeNextMonthKey('2026-11') === '2026-12' &&
        shortfallModel.hasShortfall &&
        shortfallModel.shortfallBannerTitle === ALLOWANCE_REFINO_COPY.shortfallBadge &&
        cardA?.tone === 'over' &&
        cardA.overageCents === 8_000 &&
        cardA.progressBarPercent === 100 &&
        isCleanNumber(cardA.usagePercent) &&
        isCleanNumber(readyModel.effectivePoolCents),
    );
  }

  // 2. Validação do formulário (desligada, fixo, % sobra, custom % = 100%, Solo, destinos)
  {
    const baseDraft = buildInitialAllowanceDraft({
      config: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 40_000,
        splitMode: 'equal',
        rolloverPolicy: 'accumulate_capped',
        rolloverCapPerPartnerCents: 15_000,
        invoiceReserveCoverageMode: 'credit_1x_only',
        defaultSurplusDestination: 'fire_queue',
      },
      partners: couplePartners,
      availableSurplusCents: 200_000,
    });

    const resOff = parseAllowanceConfigDraft({
      ...baseDraft,
      poolInputMode: 'off',
      isSolo: false,
      partners: couplePartners,
      availableSurplusCents: 200_000,
    });

    const resPctInvalid = parseAllowanceConfigDraft({
      ...baseDraft,
      poolInputMode: 'fixed_amount',
      fixedPoolBrl: '500,00',
      splitUiMode: 'custom_percent',
      customPercentByPartnerId: { [partnerA.uid]: '60', [partnerB.uid]: '30' },
      isSolo: false,
      partners: couplePartners,
      availableSurplusCents: 200_000,
    });

    const resPctValid = parseAllowanceConfigDraft({
      ...baseDraft,
      poolInputMode: 'fixed_amount',
      fixedPoolBrl: '100,01',
      splitUiMode: 'custom_percent',
      customPercentByPartnerId: { [partnerA.uid]: '50', [partnerB.uid]: '50' },
      isSolo: false,
      partners: couplePartners,
      availableSurplusCents: 200_000,
    });

    const resSurplusPct = parseAllowanceConfigDraft({
      ...baseDraft,
      poolInputMode: 'percent_of_surplus',
      surplusPercent: '25',
      splitUiMode: 'proportional_income',
      isSolo: true,
      partners: [partnerA],
      availableSurplusCents: 200_000,
    });

    const shareSum =
      (resPctValid.patch?.customFixedByPartnerId?.[partnerA.uid] ?? 0) +
      (resPctValid.patch?.customFixedByPartnerId?.[partnerB.uid] ?? 0);

    check(
      '2. parseAllowanceConfigDraft valida desligada, % sobra, soma 100% e Solo força igual',
      resOff.ok &&
        resOff.patch?.mode === 'off' &&
        !resPctInvalid.ok &&
        Boolean(resPctInvalid.error) &&
        resPctValid.ok &&
        resPctValid.patch?.splitMode === 'custom_fixed' &&
        shareSum === 10_001 &&
        resSurplusPct.ok &&
        resSurplusPct.patch?.monthlyPoolTargetCents === 50_000 &&
        resSurplusPct.patch?.splitMode === 'equal' &&
        ALLOWANCE_DESTINATION_OPTIONS.length === 4,
    );
  }

  // 3. Barras SVG nativas + MiniCard do Cockpit
  {
    const offSum = computeAllowanceMonthlySummary({
      household: coupleBase.household,
      accounts: coupleBase.accounts,
      creditCards: coupleBase.creditCards,
      transactions: coupleBase.transactions,
      installments: coupleBase.installments,
      fixedBills: coupleBase.fixedBills,
      medicalShifts: coupleBase.medicalShifts,
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const activeSum = computeAllowanceMonthlySummary({
      household: coupleBase.household,
      accounts: coupleBase.accounts,
      creditCards: coupleBase.creditCards,
      transactions: coupleBase.transactions,
      installments: coupleBase.installments,
      fixedBills: coupleBase.fixedBills,
      medicalShifts: coupleBase.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 30_000,
        defaultSurplusDestination: 'dreams_p2',
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });

    const offBars = buildAllowanceSvgBars(offSum);
    const activeBars = buildAllowanceSvgBars(activeSum);
    const miniOff = buildCockpitAllowanceMiniSummary(offSum);
    const miniActive = buildCockpitAllowanceMiniSummary(activeSum);

    check(
      '3. Gráficos SVG da Mesada e resumo do MiniCard do Cockpit operam em modo off e ativo',
      offBars.length === 0 &&
        activeBars.length === 3 &&
        activeBars[2].label.includes('Sonhos') &&
        !miniOff.isEnabled &&
        miniOff.headlineValueFormatted === 'Desligada' &&
        miniActive.isEnabled &&
        miniActive.tone === 'calm',
    );
  }

  // 4. Carimbo rápido no Extrato (Solo/Casal) + Ponte FamilyFinancialSnapshot ativa vs off
  {
    const soloUntagged = buildAllowanceQuickToggleLabel({
      currentPartnerId: undefined,
      isSolo: true,
      partners: [partnerA],
    });
    const soloTagged = buildAllowanceQuickToggleLabel({
      currentPartnerId: partnerA.uid,
      isSolo: true,
      partners: [partnerA],
    });
    const coupleTagged = buildAllowanceQuickToggleLabel({
      currentPartnerId: partnerB.uid,
      isSolo: false,
      partners: couplePartners,
    });

    const transferTx: Transaction = {
      id: 'tx_trf_check',
      householdId: coupleBase.household.id,
      type: 'internal_transfer',
      description: 'Transferência entre contas',
      amountCents: 50_000,
      date: '2026-12-10',
      monthKey: '2026-12',
      categoryId: 'cat_general',
      paymentMethod: 'transfer',
      paidByUid: partnerA.uid,
      scope: 'couple',
      isSettled: true,
      triageStatus: 'verified',
      createdAt: '2026-12-10T10:00:00.000Z',
    };

    const enabledState = {
      ...coupleBase,
      allowanceConfig: {
        mode: 'optional_enabled' as const,
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal' as const,
        rolloverPolicy: 'reset' as const,
        rolloverCapPerPartnerCents: 0,
        invoiceReserveCoverageMode: 'credit_1x_only' as const,
        defaultSurplusDestination: 'shield_p1' as const,
      },
    };
    const coreSnap = selectFullAppSnapshot(enabledState, {
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
      viewScope: 'couple',
    });
    const famSnap = buildFamilyFinancialSnapshot({
      state: enabledState,
      coreSnapshot: coreSnap,
      fireState: createDefaultFirePortfolioState(),
      asOfDateLocal: '2026-12-14',
    });

    check(
      '4. Carimbo do extrato adapta Solo/Casal, bloqueia transferências e ponte reflete Mesada ativa sem dupla contagem',
      !soloUntagged.isTagged &&
        soloUntagged.primaryButtonLabel === ALLOWANCE_REFINO_COPY.tagActionLabel &&
        soloTagged.isTagged &&
        soloTagged.primaryButtonLabel === ALLOWANCE_REFINO_COPY.untagActionLabel &&
        coupleTagged.partnerActions.length === 2 &&
        Boolean(coupleTagged.badgeText?.startsWith('Mesada')) &&
        !isEligibleAllowanceExpense(transferTx) &&
        famSnap.allowanceReadiness.status === 'optional_enabled' &&
        famSnap.allowanceSummary.mode === 'optional_enabled' &&
        famSnap.allowanceSummary.effectivePoolCents === 20_000 &&
        famSnap.allowanceSummary.safeToSpendImpact.isDoubleCountingBlocked,
    );
  }

  // 5. Contrato Refino V3: varredura completa de vocabulário na cópia exposta
  {
    const sampleSum = computeAllowanceMonthlySummary({
      household: coupleBase.household,
      accounts: coupleBase.accounts,
      creditCards: coupleBase.creditCards,
      transactions: coupleBase.transactions,
      installments: coupleBase.installments,
      fixedBills: coupleBase.fixedBills,
      medicalShifts: coupleBase.medicalShifts,
      allowanceConfig: {
        mode: 'optional_enabled',
        monthlyPoolTargetCents: 20_000,
        splitMode: 'equal',
        rolloverPolicy: 'accumulate_capped',
        rolloverCapPerPartnerCents: 5_000,
        defaultSurplusDestination: 'fire_queue',
      },
      targetMonth: '2026-12',
      referenceDate: '2026-12-14',
    });
    const display = buildAllowanceDisplayModel({
      summary: sampleSum,
      household: coupleBase.household,
    });
    const bars = buildAllowanceSvgBars(sampleSum);
    const mini = buildCockpitAllowanceMiniSummary(sampleSum);
    const toggle = buildAllowanceQuickToggleLabel({
      currentPartnerId: partnerA.uid,
      isSolo: false,
      partners: couplePartners,
    });
    const draftErr = parseAllowanceConfigDraft({
      ...buildInitialAllowanceDraft({
        config: sampleSum.config,
        partners: couplePartners,
        availableSurplusCents: 100_000,
      }),
      poolInputMode: 'percent_of_surplus',
      surplusPercent: '0',
      isSolo: false,
      partners: couplePartners,
      availableSurplusCents: 100_000,
    });

    const visibleCopy = [
      ...Object.values(ALLOWANCE_REFINO_COPY),
      ...ALLOWANCE_DESTINATION_OPTIONS.flatMap((d) => [d.label, d.shortDescription]),
      display.subtitle,
      display.shortfallBannerTitle ?? '',
      display.shortfallBannerDetail ?? '',
      display.splitModeLabel,
      display.rolloverRuleLabel,
      display.invoiceCoverageLabel,
      display.antiDoubleCountingNote,
      ...display.partnerCards.flatMap((p) => [p.firstName, p.statusLabel]),
      ...bars.flatMap((b) => [b.label, b.statusLabel, b.detailText]),
      mini.headlineValueFormatted,
      mini.helperText,
      toggle.badgeText ?? '',
      toggle.primaryButtonLabel,
      ...toggle.partnerActions.map((a) => a.label),
      draftErr.error ?? '',
    ]
      .join('\n')
      .toLowerCase();

    const forbiddenFound = BANNED_REFINO_TOKENS.find((token) =>
      visibleCopy.includes(token),
    );
    check(
      '5. Protocolo Refino V3: zero termos proibidos em toda cópia visível da Mesada',
      forbiddenFound === undefined,
      forbiddenFound ? `Termo proibido detectado: "${forbiddenFound}"` : undefined,
    );
  }

  return { passed, results };
}
