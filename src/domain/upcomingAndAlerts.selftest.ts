/**
 * Suíte #56 — Protocolo 20 (Etapa V3-10):
 * Bloco "Próximos dias", Calendário do Mês & Sino de Avisos.
 *
 * Valida:
 * - Aritmética pura de calendário local (ano bissexto, virada de mês/ano, zero UTC).
 * - Preferências normalizadas (`reminderDaysBefore 0..5`, `upcomingWindowDays 3..30`, `checkInDayOffset 0..5`).
 * - Gatilhos Véspera e Pós-Dia X com deduplicação estável e snooze até data local.
 * - Plantões médicos (`scheduled` / `completed_pending`) estritamente informativos (0 impacto no Livre Hoje).
 * - Alinhamento exato entre Próximos dias, Sino de Avisos e Calendário do Mês.
 * - Isolamento `couple_standard` / `medical_shift` / `clean_slate` e conformidade Refino V3.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  addLocalDays,
  buildUpcomingAndAlertsReport,
  diffLocalDays,
  markAlertKeysAsRead,
  normalizeAlertPreferences,
  setAlertUserStateEntry,
} from './upcomingAndAlertsEngine';
import {
  buildUpcomingDaysCardViewModel,
  mergeBellEntries,
  UPCOMING_ALERTS_COPY,
} from './upcomingAndAlertsViewHelpers';
import { auditUpcomingAndAlertsRule } from './runtimeInvariantAudit';

const BANNED_REFINO_TOKENS = [
  'dedupeKey',
  'alertKey',
  'snoozeUntilDateLocal',
  'dismissedAt',
  'diaX',
  'postDayX',
  'overdueTrigger',
  'pushNotification',
  'eventKey',
  'occurrenceProjection',
  'isOutlier',
  'plannedStatus',
  'varianceCents',
  'invoiceReserve',
  'spendingTruth',
  'release_payment',
  'last-write-wins',
];

export function runUpcomingAndAlertsSelfTests(): {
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

  // 1. Aritmética pura de calendário local (ano bissexto e virada de ano)
  check(
    '1. Calendário local trata ano bissexto 2024 e não-bissexto 2026 sem UTC',
    addLocalDays('2024-02-28', 1) === '2024-02-29' &&
      addLocalDays('2024-02-29', 1) === '2024-03-01' &&
      addLocalDays('2026-02-28', 1) === '2026-03-01' &&
      addLocalDays('2026-12-30', 3) === '2027-01-02' &&
      diffLocalDays('2026-12-30', '2027-01-02') === 3 &&
      diffLocalDays('2026-12-15', '2026-12-15') === 0,
  );

  // 2. Normalização segura das preferências (clamps 0..5 e 3..30)
  const clampedHigh = normalizeAlertPreferences({
    reminderDaysBefore: 99,
    upcomingWindowDays: 120,
    checkInDayOffset: 10,
    showShiftReminders: false,
  });
  const clampedLow = normalizeAlertPreferences({
    reminderDaysBefore: -3,
    upcomingWindowDays: 1,
    checkInDayOffset: -2,
  });
  check(
    '2. Preferências respeitam limites seguros (0..5 e 3..30) e defaults',
    clampedHigh.reminderDaysBefore === 5 &&
      clampedHigh.upcomingWindowDays === 30 &&
      clampedHigh.checkInDayOffset === 5 &&
      clampedHigh.showShiftReminders === false &&
      clampedLow.reminderDaysBefore === 0 &&
      clampedLow.upcomingWindowDays === 3 &&
      clampedLow.checkInDayOffset === 0,
  );

  // 3. Gatilhos Véspera e Pós-Dia X com deduplicação estável
  const coupleBase = createSeedSnapshot('couple_standard', '2026-12-14');
  const firstBill = coupleBase.fixedBills[0];
  const testRuleId = 'rule_v310_test_light';
  const stateWithRule = {
    ...coupleBase,
    recurringRules: [
      ...(coupleBase.recurringRules ?? []),
      {
        id: testRuleId,
        householdId: coupleBase.household.id,
        kind: 'fixed_expense' as const,
        title: 'Energia Teste V310',
        amountCents: 25_000,
        dayOfMonth: 15,
        frequency: 'monthly' as const,
        categoryId: firstBill?.categoryId ?? 'cat_housing',
        scope: 'couple' as const,
        paidByUid: Object.keys(coupleBase.household.members)[0] ?? 'u_a',
        isVariableAmount: true,
        historicalAmountsCents: [24_000],
        active: true,
      },
    ],
  };

  const eveReport = buildUpcomingAndAlertsReport({
    household: stateWithRule.household,
    creditCards: stateWithRule.creditCards,
    transactions: stateWithRule.transactions,
    installments: stateWithRule.installments,
    fixedBills: stateWithRule.fixedBills,
    recurringRules: stateWithRule.recurringRules,
    medicalShifts: stateWithRule.medicalShifts,
    targetMonth: '2026-12',
    todayLocal: '2026-12-14',
    scope: 'couple',
  });
  const eveKeys = eveReport.alerts.map((a) => a.key);
  const uniqueEveKeys = new Set(eveKeys);
  const hasEveAlert = eveKeys.includes(`planned_eve:${testRuleId}:2026-12`);
  const inCalendar = (eveReport.calendarMarkersByDate['2026-12-15'] ?? []).some(
    (m) => m.title === 'Energia Teste V310',
  );
  const inUpcoming = eveReport.upcomingItems.some(
    (i) => i.title === 'Energia Teste V310' && i.urgency === 'tomorrow',
  );
  check(
    '3. Véspera gera aviso deduplicado e alinha Próximos dias + Calendário do mês',
    hasEveAlert &&
      eveKeys.length === uniqueEveKeys.size &&
      inCalendar &&
      inUpcoming,
  );

  // 4. Pós-Dia X dispara quando passou do dia e permanece 'estimated'
  const postReport = buildUpcomingAndAlertsReport({
    household: stateWithRule.household,
    creditCards: stateWithRule.creditCards,
    transactions: stateWithRule.transactions,
    installments: stateWithRule.installments,
    fixedBills: stateWithRule.fixedBills,
    recurringRules: stateWithRule.recurringRules,
    medicalShifts: stateWithRule.medicalShifts,
    targetMonth: '2026-12',
    todayLocal: '2026-12-16',
    scope: 'couple',
  });
  const hasPostAlert = postReport.alerts.some(
    (a) => a.key === `planned_post_day_x:${testRuleId}:2026-12`,
  );
  const postConfirmed = buildUpcomingAndAlertsReport({
    household: stateWithRule.household,
    creditCards: stateWithRule.creditCards,
    transactions: stateWithRule.transactions,
    installments: stateWithRule.installments,
    fixedBills: stateWithRule.fixedBills,
    recurringRules: stateWithRule.recurringRules,
    medicalShifts: stateWithRule.medicalShifts,
    plannedExpenseConfirmations: {
      [`${testRuleId}:2026-12`]: {
        key: `${testRuleId}:2026-12`,
        ruleId: testRuleId,
        monthKey: '2026-12',
        status: 'confirmed',
        estimatedAmountCents: 25_000,
        confirmedAmountCents: 26_000,
        confirmedAtDateLocal: '2026-12-16',
      },
    },
    targetMonth: '2026-12',
    todayLocal: '2026-12-16',
    scope: 'couple',
  });
  const postClearedAfterConfirm = !postConfirmed.alerts.some(
    (a) => a.key === `planned_post_day_x:${testRuleId}:2026-12`,
  );
  check(
    '4. Pós-Dia X aciona enquanto estimated e some após Confirmar valor real',
    hasPostAlert && postClearedAfterConfirm,
  );

  // 5. Snooze oculta até a data local e ressurge automaticamente no dia seguinte
  const snoozedStates = setAlertUserStateEntry(
    {},
    `planned_eve:${testRuleId}:2026-12`,
    'snoozed',
    '2026-12-14',
    '2026-12-15',
  );
  const whileSnoozed = buildUpcomingAndAlertsReport({
    household: stateWithRule.household,
    creditCards: stateWithRule.creditCards,
    transactions: stateWithRule.transactions,
    installments: stateWithRule.installments,
    fixedBills: stateWithRule.fixedBills,
    recurringRules: stateWithRule.recurringRules,
    medicalShifts: stateWithRule.medicalShifts,
    alertUserStates: snoozedStates,
    targetMonth: '2026-12',
    todayLocal: '2026-12-14',
    scope: 'couple',
  });
  const afterSnooze = buildUpcomingAndAlertsReport({
    household: stateWithRule.household,
    creditCards: stateWithRule.creditCards,
    transactions: stateWithRule.transactions,
    installments: stateWithRule.installments,
    fixedBills: stateWithRule.fixedBills,
    recurringRules: stateWithRule.recurringRules,
    medicalShifts: stateWithRule.medicalShifts,
    alertUserStates: snoozedStates,
    targetMonth: '2026-12',
    todayLocal: '2026-12-15',
    scope: 'couple',
  });
  const readStates = markAlertKeysAsRead(
    {},
    [`planned_eve:${testRuleId}:2026-12`],
    '2026-12-14',
  );
  const afterRead = buildUpcomingAndAlertsReport({
    household: stateWithRule.household,
    creditCards: stateWithRule.creditCards,
    transactions: stateWithRule.transactions,
    installments: stateWithRule.installments,
    fixedBills: stateWithRule.fixedBills,
    recurringRules: stateWithRule.recurringRules,
    medicalShifts: stateWithRule.medicalShifts,
    alertUserStates: readStates,
    targetMonth: '2026-12',
    todayLocal: '2026-12-14',
    scope: 'couple',
  });
  check(
    '5. Adiar aviso oculta na data local, ressurge no prazo e Marcar como lido reduz badge',
    !whileSnoozed.alerts.some((a) => a.key === `planned_eve:${testRuleId}:2026-12`) &&
      afterSnooze.alerts.some((a) => a.key === `planned_eve:${testRuleId}:2026-12`) &&
      afterRead.unreadAlertsCount < eveReport.unreadAlertsCount,
  );

  // 6. Plantões médicos são estritamente informativos e não vazam em couple_standard
  const medState = createSeedSnapshot('medical_shift', '2026-12-14');
  const medReport = buildUpcomingAndAlertsReport({
    household: medState.household,
    creditCards: medState.creditCards,
    transactions: medState.transactions,
    installments: medState.installments,
    fixedBills: medState.fixedBills,
    recurringRules: medState.recurringRules,
    medicalShifts: medState.medicalShifts,
    targetMonth: '2026-12',
    todayLocal: '2026-12-14',
    scope: 'couple',
  });
  const coupleSnap = selectFullAppSnapshot(coupleBase, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });
  const coupleBell = mergeBellEntries(eveReport, coupleSnap.notifications);
  const shiftsAreInformative = medReport.upcomingItems
    .filter((i) => i.kind === 'medical_shift')
    .every((i) => !i.impactsSafeToSpend);
  const coupleHasNoShifts = !eveReport.upcomingItems.some(
    (i) => i.kind === 'medical_shift',
  );
  check(
    '6. Plantões são estritamente informativos (0 impacto Livre Hoje) e isolados de Casal Padrão',
    medReport.safeToSpendImpactFromShiftsCents === 0 &&
      shiftsAreInformative &&
      coupleHasNoShifts &&
      coupleBell.unreadCount === coupleBell.entries.filter((e) => !e.isRead).length,
  );

  // 7. Clean slate exibe estado vazio calmo + Refino V3 sem tokens técnicos banidos
  const cleanState = createSeedSnapshot('clean_slate', '2026-12-14');
  const cleanReport = buildUpcomingAndAlertsReport({
    household: cleanState.household,
    creditCards: cleanState.creditCards,
    transactions: cleanState.transactions,
    installments: cleanState.installments,
    fixedBills: cleanState.fixedBills,
    recurringRules: cleanState.recurringRules,
    medicalShifts: cleanState.medicalShifts,
    targetMonth: '2026-12',
    todayLocal: '2026-12-14',
    scope: 'couple',
  });
  const cleanVm = buildUpcomingDaysCardViewModel(cleanReport);
  const allCopyValues = Object.values(UPCOMING_ALERTS_COPY).join(' ');
  const leaked = BANNED_REFINO_TOKENS.filter((token) =>
    allCopyValues.includes(token),
  );
  check(
    '7. Conta Limpa exibe vazio calmo e copy do Protocolo 20 respeita Refino V3',
    cleanVm.state === 'empty' &&
      cleanVm.emptyTitle === 'Sem pendências nos próximos dias' &&
      cleanReport.unreadAlertsCount === 0 &&
      leaked.length === 0,
    leaked.length > 0 ? `Vazados: ${leaked.join(', ')}` : undefined,
  );

  // 8. Regra V3-06 (auditUpcomingAndAlertsRule): relatórios reais passam e violações sintéticas falham
  const realAuditEve = auditUpcomingAndAlertsRule(eveReport);
  const realAuditMed = auditUpcomingAndAlertsRule(medReport);
  const realAuditSnoozed = auditUpcomingAndAlertsRule(whileSnoozed, {
    alertUserStates: snoozedStates,
  });
  const realAuditConfirmed = auditUpcomingAndAlertsRule(postConfirmed, {
    confirmations: {
      [`${testRuleId}:2026-12`]: {
        key: `${testRuleId}:2026-12`,
        ruleId: testRuleId,
        monthKey: '2026-12',
        status: 'confirmed',
        estimatedAmountCents: 25_000,
        confirmedAmountCents: 26_000,
        confirmedAtDateLocal: '2026-12-16',
      },
    },
  });

  const synthDup = eveReport.alerts.length > 0
    ? auditUpcomingAndAlertsRule({
        ...eveReport,
        alerts: [eveReport.alerts[0], eveReport.alerts[0]],
        unreadAlertsCount: 2,
      })
    : { passed: false, issues: ['sem alerta base'] };
  const synthConfirmedLeak = auditUpcomingAndAlertsRule(postReport, {
    confirmations: {
      [`${testRuleId}:2026-12`]: {
        key: `${testRuleId}:2026-12`,
        ruleId: testRuleId,
        monthKey: '2026-12',
        status: 'confirmed',
        estimatedAmountCents: 25_000,
        confirmedAmountCents: 25_000,
        confirmedAtDateLocal: '2026-12-16',
      },
    },
  });
  const synthFutureSnoozeUnread = auditUpcomingAndAlertsRule(eveReport, {
    alertUserStates: {
      [`planned_eve:${testRuleId}:2026-12`]: {
        key: `planned_eve:${testRuleId}:2026-12`,
        status: 'snoozed',
        snoozedUntilDateLocal: '2026-12-20',
        updatedAtDateLocal: '2026-12-14',
      },
    },
  });
  const synthShiftImpact = auditUpcomingAndAlertsRule({
    ...medReport,
    safeToSpendImpactFromShiftsCents: 100 as unknown as 0,
  });

  check(
    '8. Regra V3-06 audita relatórios reais e detecta violações sintéticas (duplicata, confirmado, adiado futuro e plantão)',
    realAuditEve.passed &&
      realAuditMed.passed &&
      realAuditSnoozed.passed &&
      realAuditConfirmed.passed &&
      !synthDup.passed &&
      !synthConfirmedLeak.passed &&
      !synthFutureSnoozeUnread.passed &&
      !synthShiftImpact.passed,
  );

  return { passed, results };
}
