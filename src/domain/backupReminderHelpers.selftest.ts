/**
 * Suíte #47 — Lembrete Local de Backup & Calendário Local (Etapa V3-02 · Protocolo 16).
 */

import {
  detectIosOrSafari,
  diffLocalCalendarDays,
  evaluateBackupReminder,
  getTodayLocalDate,
} from './backupReminderHelpers';

export function runBackupReminderHelpersSelfTests(): {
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

  // 1. Primeiro dia de uso -> não mostrar
  const day0 = evaluateBackupReminder({
    todayLocal: '2026-12-21',
    firstUseDateLocal: '2026-12-21',
    lastExportDateLocal: null,
    snoozedDateLocal: null,
    isCloudSyncActive: false,
    isSandboxOrOnboarding: false,
    isIosOrSafari: false,
  });
  check(
    '1. Primeiro dia de uso (0 dias) nunca exibe lembrete',
    !day0.shouldShow && day0.daysSinceReference === 0,
  );

  // 2. 6 dias sem exportar -> não mostrar
  const day6 = evaluateBackupReminder({
    todayLocal: '2026-12-27',
    firstUseDateLocal: '2026-12-21',
    lastExportDateLocal: null,
    snoozedDateLocal: null,
    isCloudSyncActive: false,
    isSandboxOrOnboarding: false,
    isIosOrSafari: true,
  });
  check(
    '2. Com 6 dias sem backup ainda não exibe (limiar padrão 7 dias)',
    !day6.shouldShow && day6.daysSinceReference === 6,
  );

  // 3. 7 dias sem exportar (navegador comum) -> mostrar lembrete calmo padrão
  const day7Desktop = evaluateBackupReminder({
    todayLocal: '2026-12-28',
    firstUseDateLocal: '2026-12-21',
    lastExportDateLocal: null,
    snoozedDateLocal: null,
    isCloudSyncActive: false,
    isSandboxOrOnboarding: false,
    isIosOrSafari: false,
  });
  check(
    '3. Com 7 dias em navegador comum exibe Lembrete de backup',
    day7Desktop.shouldShow &&
      day7Desktop.daysSinceReference === 7 &&
      !day7Desktop.isIosOrSafari &&
      day7Desktop.title === 'Lembrete de backup' &&
      day7Desktop.message.includes('7 dias'),
  );

  // 4. 7+ dias no iPhone/Safari -> mostrar aviso com texto específico
  const day9Safari = evaluateBackupReminder({
    todayLocal: '2026-12-30',
    firstUseDateLocal: '2026-12-21',
    lastExportDateLocal: null,
    snoozedDateLocal: null,
    isCloudSyncActive: false,
    isSandboxOrOnboarding: false,
    isIosOrSafari: true,
  });
  check(
    '4. Com 7+ dias no iPhone/Safari exibe copy específica sem alarmismo',
    day9Safari.shouldShow &&
      day9Safari.isIosOrSafari &&
      day9Safari.title === 'Hora de guardar uma cópia' &&
      day9Safari.message.includes('9 dias') &&
      day9Safari.message.includes('iPhone/Safari'),
  );

  // 5. Após exportar hoje -> deixa de mostrar mesmo com firstUseDate antigo
  const afterExport = evaluateBackupReminder({
    todayLocal: '2026-12-30',
    firstUseDateLocal: '2026-12-01',
    lastExportDateLocal: '2026-12-30',
    snoozedDateLocal: null,
    isCloudSyncActive: false,
    isSandboxOrOnboarding: false,
    isIosOrSafari: true,
  });
  check(
    '5. Após marcar exportação hoje zera contagem e oculta banner',
    !afterExport.shouldShow && afterExport.daysSinceReference === 0,
  );

  // 6. "Ocultar por hoje" suprime no mesmo dia e volta no dia seguinte
  const snoozedSameDay = evaluateBackupReminder({
    todayLocal: '2026-12-30',
    firstUseDateLocal: '2026-12-20',
    lastExportDateLocal: null,
    snoozedDateLocal: '2026-12-30',
    isCloudSyncActive: false,
    isSandboxOrOnboarding: false,
    isIosOrSafari: true,
  });
  const afterSnoozeNextDay = evaluateBackupReminder({
    todayLocal: '2026-12-31',
    firstUseDateLocal: '2026-12-20',
    lastExportDateLocal: null,
    snoozedDateLocal: '2026-12-30',
    isCloudSyncActive: false,
    isSandboxOrOnboarding: false,
    isIosOrSafari: true,
  });
  check(
    '6. "Ocultar por hoje" suprime apenas no dia local e volta no dia seguinte',
    !snoozedSameDay.shouldShow && afterSnoozeNextDay.shouldShow,
  );

  // 7. Nuvem ativa ou sandbox/onboarding suprimem o lembrete
  const cloudActive = evaluateBackupReminder({
    todayLocal: '2026-12-30',
    firstUseDateLocal: '2026-12-01',
    lastExportDateLocal: null,
    snoozedDateLocal: null,
    isCloudSyncActive: true,
    isSandboxOrOnboarding: false,
    isIosOrSafari: true,
  });
  const onboardingOrSandbox = evaluateBackupReminder({
    todayLocal: '2026-12-30',
    firstUseDateLocal: '2026-12-01',
    lastExportDateLocal: null,
    snoozedDateLocal: null,
    isCloudSyncActive: false,
    isSandboxOrOnboarding: true,
    isIosOrSafari: true,
  });
  check(
    '7. Sincronização em nuvem ativa ou onboarding/sandbox suprimem o lembrete',
    !cloudActive.shouldShow && !onboardingOrSandbox.shouldShow,
  );

  // 8. Calendário local puro e detecção iOS/Safari
  const localLateNight = getTodayLocalDate(new Date(2026, 11, 31, 23, 55, 0));
  const diffCrossYear = diffLocalCalendarDays('2026-12-28', '2027-01-04');
  const iphoneSafari = detectIosOrSafari(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    5,
    'iPhone',
  );
  const desktopChrome = detectIosOrSafari(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    0,
    'MacIntel',
  );
  check(
    '8. Calendário local sem UTC e detecção precisa de iPhone/Safari vs Chrome',
    localLateNight === '2026-12-31' &&
      diffCrossYear === 7 &&
      iphoneSafari &&
      !desktopChrome,
  );

  // 9. Cobertura parcial entre Casa e Carteira (FIRE) não silencia o lembrete
  const onlyCoreSynced = evaluateBackupReminder({
    todayLocal: '2026-12-30',
    firstUseDateLocal: '2026-12-01',
    lastExportDateLocal: null,
    snoozedDateLocal: null,
    isCloudSyncActive: true,
    isFireCloudSyncActive: false,
    isSandboxOrOnboarding: false,
    isIosOrSafari: false,
  });
  const onlyFireSynced = evaluateBackupReminder({
    todayLocal: '2026-12-30',
    firstUseDateLocal: '2026-12-01',
    lastExportDateLocal: null,
    snoozedDateLocal: null,
    isCloudSyncActive: false,
    isFireCloudSyncActive: true,
    isSandboxOrOnboarding: false,
    isIosOrSafari: false,
  });
  const bothSynced = evaluateBackupReminder({
    todayLocal: '2026-12-30',
    firstUseDateLocal: '2026-12-01',
    lastExportDateLocal: null,
    snoozedDateLocal: null,
    isCloudSyncActive: true,
    isFireCloudSyncActive: true,
    isSandboxOrOnboarding: false,
    isIosOrSafari: true,
  });
  check(
    '9. Cobertura parcial entre Casa e Carteira mantém aviso claro; apenas ambas silenciam',
    onlyCoreSynced.shouldShow &&
      onlyCoreSynced.message.includes('Carteira de Longo Prazo') &&
      onlyFireSynced.shouldShow &&
      onlyFireSynced.message.includes('Casa e lançamentos') &&
      !bothSynced.shouldShow,
  );

  return { passed, results };
}
