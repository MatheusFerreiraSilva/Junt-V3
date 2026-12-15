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

export interface SelfTestSuiteSummary {
  suite: string;
  passed: boolean;
  details: string[];
}

export interface AllJuntoSelfTestsReport {
  allPassed: boolean;
  totalSuites: number;
  passedSuites: number;
  summary: SelfTestSuiteSummary[];
}

/**
 * Executa toda a suíte determinística de regressão do Juntô (Etapas 02 a 17) em TypeScript puro.
 */
export function runAllJuntoSelfTests(): AllJuntoSelfTestsReport {
  const suites: Array<{
    suite: string;
    run: () => { passed: boolean; results: string[] };
  }> = [
    { suite: 'Etapa 02 — Currency & Cents', run: runCurrencySelfTests },
    { suite: 'Etapa 04 — Ledger, Parcelas & SafeToSpend', run: runPhase4SelfTests },
    { suite: 'Etapa 05 — Orçamento com Proveniência & Food Pacing', run: runPhase5SelfTests },
    { suite: 'Etapa 06 — Crédito Tripartite, VPL, Teto & Score', run: runPhase6SelfTests },
    { suite: 'Etapa 07 — Médicos, Protocolo X, Casal, Calendário & Forecast', run: runPhase7SelfTests },
    { suite: 'Etapa 08 — DomainSelectors & SeedHouseholdData', run: runPhase8SelfTests },
    { suite: 'Etapa 09 — OmniInputParser (NLP Determinístico)', run: runPhase9SelfTests },
    { suite: 'Etapa 12 — FlowLedgerHelpers (Soma Zero & Filtros)', run: runFlowLedgerSelfTests },
    { suite: 'Etapas 13 & 14 — Credit & Medical Helpers', run: runCreditMedicalSelfTests },
    { suite: 'Etapas 15 & 16 — Wealth & Couple Helpers', run: runWealthCoupleSelfTests },
    { suite: 'Etapa 17 — StatementImportParser (CSV/OFX/Duplicidades)', run: runStatementImportSelfTests },
  ];

  const summary: SelfTestSuiteSummary[] = suites.map(({ suite, run }) => {
    const report = run();
    return {
      suite,
      passed: report.passed,
      details: report.results,
    };
  });

  const passedSuites = summary.filter((item) => item.passed).length;

  return {
    allPassed: passedSuites === summary.length,
    totalSuites: summary.length,
    passedSuites,
    summary,
  };
}
