import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  buildCoffeeRitualDraft,
  COFFEE_INTENTION_MAX_CHARS,
  evaluateCoffeeRitualCommitGuard,
  generateCoffeeRitualWhatsAppText,
  getCoffeeRitualAvailability,
  sanitizeIntentionNote,
} from './coffeeRitualHelpers';
import { computeStateDigest } from './whatIfWorkbenchHelpers';

export function runCoffeeRitualSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const check = (label: string, cond: boolean, detail?: string) => {
    results.push(
      cond ? `PASS: ${label}` : `FAIL: ${label}${detail ? ` (${detail})` : ''}`,
    );
  };

  const medState = createSeedSnapshot('medical_shift');
  const coupleState = createSeedSnapshot('couple_standard');
  const soloState = createSeedSnapshot('individual_solo');
  const cleanState = createSeedSnapshot('clean_slate');

  // Cenário 1: disponibilidade (dia 20 = preview, dia 28 e 03 = official, mês selado = already_closed)
  const day20 = getCoffeeRitualAvailability(medState, '2026-12-20T12:00:00Z');
  const day28 = getCoffeeRitualAvailability(medState, '2026-12-28T12:00:00Z');
  const day03 = getCoffeeRitualAvailability(medState, '2027-01-03T12:00:00Z');
  const sealedState = {
    ...medState,
    monthlyClosings: [
      {
        id: 'seal_test',
        householdId: medState.household.id,
        closedMonthKey: day28.closedMonthKey,
        targetMonthKey: day28.targetMonthKey,
        carryoverCents: 0,
        carryoverRouting: 'keep_in_cash' as const,
        payYourselfFirstPercent: 20,
        investedAmountCents: 0,
        essentialCommitmentsTotalCents: 0,
        variableAllowancePoolCents: 0,
        activeAllowanceCommitmentsDeductedCents: 0,
        recalibrationCount: 0,
        completedAt: '2026-12-28T12:00:00Z',
        isColdStart: false,
      },
    ],
  };
  const already = getCoffeeRitualAvailability(sealedState, '2026-12-28T12:00:00Z');
  check(
    'Cenário 1: janela oficial dias 25–5, dia 20 em prévia e mês fechado como already_closed',
    day20.mode === 'preview' &&
      day28.mode === 'official' &&
      day03.mode === 'official' &&
      already.mode === 'already_closed',
    `d20=${day20.mode}, d28=${day28.mode}, d03=${day03.mode}, already=${already.mode}`,
  );

  // Cenário 2: plantões pendentes/agendados ficam fora das entradas realizadas em caixa
  const medDraft = buildCoffeeRitualDraft({
    state: medState,
    nowISO: '2026-12-20T12:00:00Z',
  });
  const pendingShifts = medState.medicalShifts.filter(
    (s) =>
      s.monthKey <= medDraft.availability.closedMonthKey &&
      (s.status === 'scheduled' || s.status === 'completed_pending'),
  );
  check(
    'Cenário 2: plantões scheduled/completed_pending contabilizados fora do caixa',
    medDraft.pendingShiftsOutsideCashCount === pendingShifts.length,
    `draft=${medDraft.pendingShiftsOutsideCashCount}, expected=${pendingShifts.length}`,
  );

  // Cenário 3: teto de rollover <= 100%
  check(
    'Cenário 3: teto de carregamento respeita limite <= 100%',
    medDraft.rolloverCapPercent > 0 && medDraft.rolloverCapPercent <= 100,
    `cap=${medDraft.rolloverCapPercent}`,
  );

  // Cenário 4: modo individual_solo e clean_slate sem transação fantasma de casal
  const soloDraft = buildCoffeeRitualDraft({
    state: soloState,
    nowISO: '2026-12-28T12:00:00Z',
  });
  const cleanDraft = buildCoffeeRitualDraft({
    state: cleanState,
    nowISO: '2026-12-28T12:00:00Z',
  });
  const soloGuard = evaluateCoffeeRitualCommitGuard({
    state: soloState,
    availabilityMode: 'official',
    draft: soloDraft,
    choices: {
      closedMonthKey: soloDraft.availability.closedMonthKey,
      targetMonthKey: soloDraft.availability.targetMonthKey,
      carryoverRouting: 'keep_in_cash',
      payYourselfFirstPercent: 20,
      coupleAction: 'skip_solo',
      elasticityMode: 'balanced_50_50',
      intentionNote: '',
      executeInvestmentTransferNow: false,
      completedAtISO: '2026-12-28T12:00:00Z',
    },
  });
  check(
    'Cenário 4: solo e clean_slate sem acerto fantasma de casal',
    !soloDraft.isCoupleMode &&
      !cleanDraft.isCoupleMode &&
      soloGuard.applied &&
      !soloGuard.shouldEmitCoupleEqualized,
  );

  // Cenário 5: idempotência 2x close (Lei #20)
  const twiceGuard = evaluateCoffeeRitualCommitGuard({
    state: sealedState,
    availabilityMode: 'official',
    draft: buildCoffeeRitualDraft({
      state: sealedState,
      nowISO: '2026-12-28T12:00:00Z',
    }),
    choices: {
      closedMonthKey: day28.closedMonthKey,
      targetMonthKey: day28.targetMonthKey,
      carryoverRouting: 'split_50_50',
      payYourselfFirstPercent: 20,
      coupleAction: 'carry_to_next_month',
      elasticityMode: 'balanced_50_50',
      intentionNote: '',
      executeInvestmentTransferNow: false,
      completedAtISO: '2026-12-28T12:00:00Z',
    },
  });
  check(
    'Cenário 5: fechar 2x o mesmo mês é bloqueado por idempotência',
    !twiceGuard.applied && twiceGuard.reason === 'already_closed',
  );

  // Cenário 6: modo preview jamais aplica fechamento nem muta estado
  const digestBefore = computeStateDigest(coupleState);
  const coupleDraftPreview = buildCoffeeRitualDraft({
    state: coupleState,
    nowISO: '2026-12-20T12:00:00Z',
  });
  const previewGuard = evaluateCoffeeRitualCommitGuard({
    state: coupleState,
    availabilityMode: 'preview',
    draft: coupleDraftPreview,
    choices: {
      closedMonthKey: coupleDraftPreview.availability.closedMonthKey,
      targetMonthKey: coupleDraftPreview.availability.targetMonthKey,
      carryoverRouting: 'route_to_wealth',
      payYourselfFirstPercent: 25,
      coupleAction: 'mark_settled',
      elasticityMode: 'wealth_acceleration',
      intentionNote: 'Fechar o ano com paz',
      executeInvestmentTransferNow: true,
      completedAtISO: '2026-12-20T12:00:00Z',
    },
  });
  const digestAfter = computeStateDigest(coupleState);
  check(
    'Cenário 6: preview não fecha mês real nem muta estado',
    !previewGuard.applied &&
      previewGuard.reason === 'preview_mode' &&
      digestBefore === digestAfter,
  );

  // Cenário 7: carta pro WhatsApp sem jargão, sem palavra médica fora do perfil e sem -R$ 0,00 / NaN
  const letter = generateCoffeeRitualWhatsAppText({
    closedMonthKey: '2026-11',
    targetMonthKey: '2026-12',
    householdName: 'Nossa Casa',
    profileMode: 'couple_standard',
    isPreview: true,
    realInflowsCents: 1_000_000,
    realOutflowsCents: 800_000,
    netSavedCents: -0,
    carryoverRouting: 'split_50_50',
    routedToWealthCents: 100_000,
    cashKeptCents: 100_000,
    savedFromImpulseTotalCents: 45_000,
    coupleBalanceCents: 0,
    coupleAction: 'carry_to_next_month',
    elasticityMode: 'balanced_50_50',
    intentionNote: '<script>alert(1)</script>Viajar em fevereiro',
  });
  check(
    'Cenário 7: carta WhatsApp limpa (sem jargão, sem médico, sem -R$ 0,00, sem NaN)',
    !/__whatif_|\[rec:|clean_slate|D30_MEDIUM|NaN|-R\$\s*0,00|<script>|plant[aã]o|hospital|glosa/i.test(
      letter,
    ) && letter.includes('R$ 0,00'),
    letter,
  );

  // Cenário 8: sanitização e truncamento em 140 chars da intenção
  const longBad = `<script>evil()</script><b>${'a'.repeat(220)}</b>`;
  const cleanNote = sanitizeIntentionNote(longBad);
  check(
    'Cenário 8: intenção sanitiza HTML/script e trunca em <= 140 caracteres',
    !/<|>|script|evil/i.test(cleanNote) &&
      cleanNote.length === COFFEE_INTENTION_MAX_CHARS,
    `len=${cleanNote.length}`,
  );

  return {
    passed: results.every((line) => line.startsWith('PASS:')),
    results,
  };
}
