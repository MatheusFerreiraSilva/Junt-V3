import { runSecurityResilienceSelfTests } from '../services/securityResilience.test';
import { runCurrencySelfTests } from '../utils/currency.test';
import { runCreditMedicalSelfTests } from './creditMedicalHelpers.selftest';
import { runFlowLedgerSelfTests } from './flowLedgerHelpers.test';
import { runPhase4SelfTests } from './phase4.selftest';
import { runPhase5SelfTests } from './phase5.selftest';
import { runPhase6SelfTests } from './phase6.selftest';
import { runPhase7SelfTests } from './phase7.selftest';
import { runPhase8SelfTests } from './phase8.selftest';
import { runPhase9SelfTests } from './phase9.selftest';
import { runStatementImportSelfTests } from './statementImportParser.selftest';
import { runWealthCoupleSelfTests } from './wealthCoupleHelpers.selftest';

export interface SelfTestSuiteResult {
  name: string;
  passed: boolean;
  assertions: number;
  error?: string;
  details: string[];
}

export interface AllJuntoSelfTestsReport {
  allPassed: boolean;
  totalSuites: number;
  passedSuites: number;
  totalAssertions: number;
  durationMs: number;
  suites: SelfTestSuiteResult[];
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/**
 * Executa todas as 12 suítes determinísticas de regressão do Juntô (Etapas 02 a 21)
 * de forma pura no navegador ou em Node.
 */
export function runAllJuntoSelfTests(): AllJuntoSelfTestsReport {
  const startedAt = nowMs();

  const definitions: Array<{
    name: string;
    run: () => { passed: boolean; results: string[] };
  }> = [
    { name: 'Etapa 02 — Aritmética em Centavos & Moeda', run: runCurrencySelfTests },
    { name: 'Etapa 04 — Ledger, Parcelas Virtuais & SafeToSpend', run: runPhase4SelfTests },
    { name: 'Etapa 05 — Orçamento com Proveniência & Food Pacing', run: runPhase5SelfTests },
    { name: 'Etapa 06 — Crédito Tripartite, VPL, Teto 12m & Score', run: runPhase6SelfTests },
    { name: 'Etapa 07 — Médicos, Protocolo X, Casal, Calendário & Forecast', run: runPhase7SelfTests },
    { name: 'Etapa 08 — DomainSelectors & SeedHouseholdData', run: runPhase8SelfTests },
    { name: 'Etapa 09 — OmniInputParser (NLP Determinístico)', run: runPhase9SelfTests },
    { name: 'Etapa 12 — FlowLedgerHelpers (Soma Zero & Filtros)', run: runFlowLedgerSelfTests },
    { name: 'Etapas 13 & 14 — Credit & Medical Helpers', run: runCreditMedicalSelfTests },
    { name: 'Etapas 15 & 16 — Wealth & Couple Helpers', run: runWealthCoupleSelfTests },
    { name: 'Etapa 17 — StatementImportParser (CSV/OFX/Duplicidades)', run: runStatementImportSelfTests },
    { name: 'Etapa 20 — Segurança, Checksum de Backup & Offline Queue', run: runSecurityResilienceSelfTests },
  ];

  const suites: SelfTestSuiteResult[] = definitions.map(({ name, run }) => {
    try {
      const report = run();
      const firstFail = report.results.find((line) => line.startsWith('FAIL:'));
      return {
        name,
        passed: report.passed,
        assertions: report.results.length,
        error: report.passed ? undefined : (firstFail ?? 'Falha de asserção detectada'),
        details: report.results,
      };
    } catch (err) {
      return {
        name,
        passed: false,
        assertions: 0,
        error: err instanceof Error ? err.message : 'Erro inesperado na suíte',
        details: [],
      };
    }
  });

  const passedSuites = suites.filter((item) => item.passed).length;
  const totalAssertions = suites.reduce((acc, item) => acc + item.assertions, 0);
  const durationMs = Math.max(0, Math.round((nowMs() - startedAt) * 10) / 10);

  return {
    allPassed: passedSuites === suites.length,
    totalSuites: suites.length,
    passedSuites,
    totalAssertions,
    durationMs,
    suites,
  };
}
