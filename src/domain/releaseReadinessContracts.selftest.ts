/**
 * Suíte #46 — Contratos de Prontidão Release 1.0 & Diagnóstico Sem PII (V2-39).
 */

import {
  assertZeroSensitiveTokens,
  buildAnonymousDiagnosticReport,
  evaluateReleaseReadinessChecks,
  JUNTO_APP_VERSION,
} from './releaseReadinessHelpers';

export function runReleaseReadinessContractsSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (condition: boolean, label: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}`);
    }
  };

  // 1. Versão oficial 1.0.0
  check(JUNTO_APP_VERSION === '1.0.0', 'JUNTO_APP_VERSION é exatamente 1.0.0');

  // 2. Modo Somente local + Copiloto offline NÃO impedem Selo 1.0
  const localReady = evaluateReleaseReadinessChecks({
    totalSuites: 46,
    passedSuites: 46,
    totalInvariants: 26,
    passedInvariants: 26,
    hasSwSupport: true,
    isOnline: false,
    firebaseConfigured: false,
    copilotMode: 'offline_local',
    hasLocalBackupMeta: true,
    storageAvailable: true,
    profileMode: 'couple_standard',
  });
  check(
    localReady.overallStatus === 'ready_1_0' &&
      localReady.checks.find((c) => c.id === 'cloud_sync')?.status === 'info' &&
      localReady.checks.find((c) => c.id === 'copilot')?.status === 'info' &&
      localReady.headline.includes('Juntô'),
    'evaluateReleaseReadinessChecks aprova Selo 1.0 mesmo em modo Somente local + Copiloto offline',
  );

  // 3. Falha em suíte ou lei derruba status para attention
  const failedSuites = evaluateReleaseReadinessChecks({
    totalSuites: 46,
    passedSuites: 45,
    totalInvariants: 26,
    passedInvariants: 26,
    hasSwSupport: true,
    isOnline: true,
    firebaseConfigured: false,
    copilotMode: 'offline_local',
    hasLocalBackupMeta: true,
    storageAvailable: true,
    profileMode: 'individual_solo',
  });
  const failedLaws = evaluateReleaseReadinessChecks({
    totalSuites: 46,
    passedSuites: 46,
    totalInvariants: 26,
    passedInvariants: 25,
    hasSwSupport: true,
    isOnline: true,
    firebaseConfigured: false,
    copilotMode: 'offline_local',
    hasLocalBackupMeta: true,
    storageAvailable: true,
    profileMode: 'couple_standard',
  });
  check(
    failedSuites.overallStatus === 'attention' &&
      failedLaws.overallStatus === 'attention',
    'evaluateReleaseReadinessChecks sinaliza attention se qualquer suíte ou lei falhar',
  );

  // 4. Relatório anônimo contém versão, contadores e passa em assertZeroSensitiveTokens
  const report = buildAnonymousDiagnosticReport(localReady, {
    generatedAtIso: '2026-12-21T12:00:00.000Z',
    themeLabel: 'Warm Paper',
    hasSwSupport: true,
    isOnline: false,
    storageKB: '42,5',
  });
  const reportAudit = assertZeroSensitiveTokens(report);
  check(
    report.includes('Juntô v1.0.0') &&
      report.includes('46/46') &&
      report.includes('26/26') &&
      reportAudit.safe,
    'buildAnonymousDiagnosticReport inclui versão/contadores e passa na verificação anti-PII',
  );

  // 5. assertZeroSensitiveTokens bloqueia chaves, Bearer, CPF e e-mail
  const badKey = assertZeroSensitiveTokens('key=AIzaSyDummyKeyValue123456');
  const badSk = assertZeroSensitiveTokens('token=sk-1234567890abcdef');
  const badBearer = assertZeroSensitiveTokens('Authorization: Bearer abcdef123456');
  const badCpf = assertZeroSensitiveTokens('CPF: 123.456.789-00');
  const badEmail = assertZeroSensitiveTokens('contato: pessoa@exemplo.com');
  check(
    !badKey.safe && !badSk.safe && !badBearer.safe && !badCpf.safe && !badEmail.safe,
    'assertZeroSensitiveTokens bloqueia AIza, sk-, Bearer, CPF e e-mail',
  );

  // 6. Grafia oficial Juntô e zero termos médicos obrigatórios nos labels de release/diagnóstico
  const allLabels = [
    localReady.headline,
    ...localReady.checks.map((c) => `${c.label} ${c.detail}`),
    report,
  ].join(' ');
  const hasMedicalTerm = /plant[aã]o|m[eé]dic|crm|glosa/i.test(allLabels);
  const hasWrongJunto = /\bJunto\b/.test(allLabels);
  check(
    !hasMedicalTerm && !hasWrongJunto && allLabels.includes('Juntô'),
    'Labels de release/diagnóstico usam grafia oficial Juntô e zero termos médicos obrigatórios',
  );

  return { passed, results };
}
