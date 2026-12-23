import { runSecurityResilienceSelfTests } from '../services/securityResilience.test';
import { runCurrencySelfTests } from '../utils/currency.test';
import { runAllowanceEngineSelfTests } from './allowanceEngine.selftest';
import { runAllowanceUiContractsSelfTests } from './allowanceUiContracts.selftest';
import { runBackupReminderHelpersSelfTests } from './backupReminderHelpers.selftest';
import { runCardCycleEngineSelfTests } from './cardCycleEngine.selftest';
import { runCinemaVaultAndTier3SelfTests } from './cinemaVaultAndTier3.selftest';
import { runCockpitFluxoScenariosSelfTests } from './cockpitFluxoScenarios.selftest';
import { runCoffeeRitualSelfTests } from './coffeeRitual.selftest';
import { runCopilotContextAndGuardrailsSelfTests } from './copilotContextAndGuardrails.selftest';
import { runCreditMedicalSelfTests } from './creditMedicalHelpers.selftest';
import { runDecisionArenaAndQuarantineSelfTests } from './decisionArenaAndQuarantine.selftest';
import { runDecisionEngineSelfTests } from './decisionEngine.selftest';
import { runDopamineAudioAndVisualContractsSelfTests } from './dopamineAudioAndVisualContracts.selftest';
import { runDopamineDirectorSelfTests } from './dopamineDirector.selftest';
import { runFlowChartsViewHelpersSelfTests } from './flowChartsViewHelpers.selftest';
import { runFamilyFinancialSnapshotSelfTests } from './familyFinancialSnapshot.selftest';
import { runFamilyPoolEngineSelfTests } from './familyPoolEngine.selftest';
import { runFamilyPoolUiContractsSelfTests } from './familyPoolUiContracts.selftest';
import { runFireAutoSyncControllerSelfTests } from './fireAutoSyncController.selftest';
import { runFireExecutionAndWithdrawalUiSelfTests } from './fireExecutionAndWithdrawalUi.selftest';
import { runFireFreedomUiHelpersSelfTests } from './fireFreedomUiHelpers.selftest';
import { runFireIndependenceEngineSelfTests } from './fireIndependenceEngine.selftest';
import { runFirePortfolioEnginesSelfTests } from './firePortfolioEngines.selftest';
import { runFirePortfolioUiHelpersSelfTests } from './firePortfolioUiHelpers.selftest';
import { runFireSkeletonAndInvariantsSelfTests } from './fireSkeletonAndInvariants.selftest';
import { runFireWhatIfSandboxSelfTests } from './fireWhatIfSandbox.selftest';
import { runFlowLedgerSelfTests } from './flowLedgerHelpers.test';
import { runFreedomFireBridgeSelfTests } from './freedomFireBridge.selftest';
import { runFreedomFireUiContractsSelfTests } from './freedomFireUiContracts.selftest';
import { runMedicalA11yPwaSelfTests } from './medicalA11yPwa.selftest';
import { runMicroenvironmentConfigSelfTests } from './microenvironmentConfig.selftest';
import { runMonthlyClosingEngineSelfTests } from './monthlyClosingEngine.selftest';
import { runMotionAndLauncherSelfTests } from './motionAndLauncher.selftest';
import { runOnboardingCinemaLightSelfTests } from './onboardingCinemaLight.selftest';
import { runOracleEnginesSelfTests } from './oracleEngines.selftest';
import { runPatrimonioCasalSettingsScenariosSelfTests } from './patrimonioCasalSettingsScenarios.selftest';
import { runPayerReliabilityEngineSelfTests } from './payerReliabilityEngine.selftest';
import { runPayerReliabilityUiContractsSelfTests } from './payerReliabilityUiContracts.selftest';
import { runPerfAndA11yContractsSelfTests } from './perfAndA11yContracts.selftest';
import { runPhase4SelfTests } from './phase4.selftest';
import { runPhase5SelfTests } from './phase5.selftest';
import { runPhase6SelfTests } from './phase6.selftest';
import { runPhase7SelfTests } from './phase7.selftest';
import { runPhase8SelfTests } from './phase8.selftest';
import { runPhase9SelfTests } from './phase9.selftest';
import { runReactiveV2LayerSelfTests } from './reactiveV2Layer.selftest';
import { runRecurringEngineSelfTests } from './recurringEngine.selftest';
import { runRefinoCopyContractSelfTests } from './refinoCopyContract.selftest';
import { runReleaseReadinessContractsSelfTests } from './releaseReadinessContracts.selftest';
import { runRolloverEngineSelfTests } from './rolloverEngine.selftest';
import { runSpendingTruthEngineSelfTests } from './spendingTruthEngine.selftest';
import { runSpendingTruthUiContractsSelfTests } from './spendingTruthUiContracts.selftest';
import { runStatementImportSelfTests } from './statementImportParser.selftest';
import { runSyncAndSecurityHelpersSelfTests } from './syncAndSecurityHelpers.selftest';
import { runUpcomingAndAlertsSelfTests } from './upcomingAndAlerts.selftest';
import { runWealthCoupleSelfTests } from './wealthCoupleHelpers.selftest';
import { runWealthAndFireChartsHelpersSelfTests } from './wealthAndFireChartsHelpers.selftest';
import { runWealthProjectionEngineSelfTests } from './wealthProjectionEngine.selftest';
import { runWhatIfSandboxEngineSelfTests } from './whatIfSandboxEngine.selftest';
import { runWhatIfWorkbenchSelfTests } from './whatIfWorkbench.selftest';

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
 * Executa todas as 61 suítes determinísticas de regressão do Juntô (V1 Etapas 02–21 + V2 Etapas V2-04–V2-39 + V3 Etapas V3-02–V3-15)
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
    { name: 'Etapa V2-04 — Microambientes & Navegação EIXO (4x16)', run: runMicroenvironmentConfigSelfTests },
    { name: 'Etapa V2-05 — Recorrências, Lei #11 & Anomalias (CADÊNCIA)', run: runRecurringEngineSelfTests },
    { name: 'Etapa V2-06 — Radar de Ciclo de Cartão & Lei #12 (CADÊNCIA)', run: runCardCycleEngineSelfTests },
    { name: 'Etapa V2-07 — Juros Compostos Reais & Liquidez (Leis #13 e #14)', run: runWealthProjectionEngineSelfTests },
    { name: 'Etapa V2-09 — Oráculo Fiscal Híbrido PF/PJ (Lei #15) & VPL 2.0', run: runOracleEnginesSelfTests },
    { name: 'Etapa V2-10 — ROLLOVER: Elasticidade 60/30/10, Carregamento & Reconciliação (Leis #17 e #18)', run: runRolloverEngineSelfTests },
    { name: 'Etapa V2-11 — DECISÃO: Custeio Carimbado (Lei #19), Arena 3 Caminhos & Catálogo 20 Itens', run: runDecisionEngineSelfTests },
    { name: 'Etapa V2-12 — FECHAMENTO: Ritual do Café em 7 Atos & Selo Idempotente (Lei #20)', run: runMonthlyClosingEngineSelfTests },
    { name: 'Etapa V2-13 — ORÁCULO: Laboratório Sandbox "E Se?" Isolado em Memória (Lei #16)', run: runWhatIfSandboxEngineSelfTests },
    { name: 'Etapas V2-14 & V2-15 — Onda V2-3: Fachada domainSelectors V2.2 & Ações Atômicas FinanceContext', run: runReactiveV2LayerSelfTests },
    { name: 'Etapa V2-16 — Onda V2-4: Navegação 2 Níveis (4 Super-Abas × 16 Blocos), Launcher ⌘K & Round-Trip V2.2', run: runMotionAndLauncherSelfTests },
    { name: 'Etapa V2-17 — Onda V2-4: Fatiamento Cockpit + Fluxo, Desacoplamento Plantões & Cenários Reais', run: runCockpitFluxoScenariosSelfTests },
    { name: 'Etapa V2-18 — Onda V2-4: Patrimônio Piramidal, Casal Puro, Ajustes & Cenários Reais', run: runPatrimonioCasalSettingsScenariosSelfTests },
    { name: 'Etapa V2-19 — Protocolo Refino: Voz Juntô, Orçamento 390px, Sinônimos ⌘K & Isolamento', run: runRefinoCopyContractSelfTests },
    { name: 'Etapa V2-20 — Protocolo Dopamina (Núcleo Puro): Tiers 0–3, Cooldown 24h, Trava Ética & Grace Window', run: runDopamineDirectorSelfTests },
    { name: 'Etapa V2-21 — Protocolo Dopamina (Tiers 0–2): Soft Foley, Living Mesh, 6 Humores Mascote & Fila GPU', run: runDopamineAudioAndVisualContractsSelfTests },
    { name: 'Etapa V2-22 — Arena Decisão (3 Caminhos) & Ciclo Completo Pausa de 48h Idempotente', run: runDecisionArenaAndQuarantineSelfTests },
    { name: 'Etapa V2-23 — Simulador "E Se?" do Mês & Casal (Isolamento __whatif_, Presets & Rascunhos)', run: runWhatIfWorkbenchSelfTests },
    { name: 'Etapa V2-24 — Ritual do Café em 7 Atos (Prévia/Oficial, Idempotência & Carta WhatsApp)', run: runCoffeeRitualSelfTests },
    { name: 'Etapa V2-25 — Esqueleto FIRE & Carteira (4 ETFs, Backup Seguro, Leis #21–#26 & ⌘K)', run: runFireSkeletonAndInvariantsSelfTests },
    { name: 'Etapa V2-26 — Motor P13 Liberdade (SWR, Fisher, Coast FIRE, 3 Degraus, Saque Único & 5 Marcos)', run: runFireIndependenceEngineSelfTests },
    { name: 'Etapa V2-27 — Motores P14 Carteira (Hamilton, Zero-IR, Radar ±5pp, Gross-Up, Escudo Amarelo & DARF 6015)', run: runFirePortfolioEnginesSelfTests },
    { name: 'Etapa V2-28 — UI Simples P14 Carteira (Filtro Titularidade, Contador Zen, Cotas/Troco, Snapshots & Auditoria #1)', run: runFirePortfolioUiHelpersSelfTests },
    { name: 'Etapa V2-29 — UI Simples P13 Liberdade (Hero FIRE, SWR/Fisher, 5 Marcos, Metas & Pílula Cockpit)', run: runFireFreedomUiHelpersSelfTests },
    { name: 'Etapa V2-30 — UI Avançada P14 (Radar ±5 p.p., Pilares 100%, Aporte Zero-IR/Menos Ordens & Saques DARF 6015)', run: runFireExecutionAndWithdrawalUiSelfTests },
    { name: 'Etapa V2-31 — Sandbox "E se? FIRE" (__fire_whatif_ Isolado, Degraus, Saque Único & Folga Extra)', run: runFireWhatIfSandboxSelfTests },
    { name: 'Etapa V2-32 — Cutscenes Tier 3 & Sala de Cinema (Acorde Maj9, Press & Hold, Cofre Isolado & Anti-Loop F5)', run: runCinemaVaultAndTier3SelfTests },
    { name: 'Etapa V2-33 — Primitivas SVG Puras & 3 Gráficos Interativos de Fluxo (Zero Libs, Toque/Teclado WCAG AA)', run: runFlowChartsViewHelpersSelfTests },
    { name: 'Etapa V2-34 — Gráficos SVG de Patrimônio & FIRE (Rosca 4 ETFs, Snapshots, Curva Dupla Fisher & 3 Potes)', run: runWealthAndFireChartsHelpersSelfTests },
    { name: 'Etapa V2-35 — Copiloto Juntô (Contexto Sanitizado Sem PII, Voz Oficial, Guardrails CVM & Offline Local)', run: runCopilotContextAndGuardrailsSelfTests },
    { name: 'Etapa V2-36 — Onboarding Cinema Light (3 Passos < 60s, Defaults Neutros, Sanitização & Voz Juntô)', run: runOnboardingCinemaLightSelfTests },
    { name: 'Etapa V2-37 — Performance, ChunkLoadError Offline, Roving Index, Reduced Motion & Brief WhatsApp', run: runPerfAndA11yContractsSelfTests },
    { name: 'Etapa V2-38 — Segurança Cloud, Sanitização Sem __fire_whatif_, Conflito Offline-First & Backup Unificado', run: runSyncAndSecurityHelpersSelfTests },
    { name: 'Etapa V2-39 — Selo Juntô 1.0, Diagnóstico Anônimo Anti-PII & Copy Oficial', run: runReleaseReadinessContractsSelfTests },
    { name: 'Etapa V3-02 — Lembrete Local de Backup, Calendário Local & Regra iPhone/Safari', run: runBackupReminderHelpersSelfTests },
    { name: 'Etapa V3-03 — Controlador Auto-Sync Suave FIRE (Opt-in, Debounce, Single-flight, Backoff & Conflito)', run: runFireAutoSyncControllerSelfTests },
    { name: 'Etapa V3-03 — Ponte de Leitura Unificada da Família (Pote 3 vs. FIRE, Sem Dupla Contagem)', run: runFamilyFinancialSnapshotSelfTests },
    { name: 'Etapa V3-04 — Engine Dinheiro da Família (Pool Sem Acerto, splitPayments, Migração Idempotente & Refino)', run: runFamilyPoolEngineSelfTests },
    { name: 'Etapa V3-05 — UI Dinheiro da Família (Cards, Divisão entre Bancos, Modo Antigo & Refino)', run: runFamilyPoolUiContractsSelfTests },
    { name: 'Etapa V3-06 — Engine Liberdade = Carteira FIRE (Zero Dupla Contagem, Migração Assistida & Fila Idempotente)', run: runFreedomFireBridgeSelfTests },
    { name: 'Etapa V3-07 — UI Liberdade = Carteira FIRE, Fila Pendente & Contratos Refino V3', run: runFreedomFireUiContractsSelfTests },
    { name: 'Etapa V3-08 — Engine 3 Pilares: Gasto Real, Gasto Programado & Guardado para Fatura', run: runSpendingTruthEngineSelfTests },
    { name: 'Etapa V3-09 — UI Protocolo 19: Gasto Real, Gasto Programado, Guardado para Fatura & Refino V3', run: runSpendingTruthUiContractsSelfTests },
    { name: 'Etapa V3-10 — Protocolo 20: Próximos dias, Calendário do Mês & Sino de Avisos', run: runUpcomingAndAlertsSelfTests },
    { name: 'Etapa V3-11 — Engine "Mesada" Opcional & Fechamento Regras V3-06 / V3-07', run: runAllowanceEngineSelfTests },
    { name: 'Etapa V3-12 — UI "Mesada" Opcional, Carimbo no Extrato, Cockpit & Refino', run: runAllowanceUiContractsSelfTests },
    { name: 'Etapa V3-13 — Engine Pagadores e Atrasos, Regra V3-08 & Dossiê de Cobrança', run: runPayerReliabilityEngineSelfTests },
    { name: 'Etapa V3-14 — UI Pagadores e Atrasos, Simulador de Estresse & Contratos Refino', run: runPayerReliabilityUiContractsSelfTests },
    { name: 'Etapa V3-15 — Modo Médico, Acessibilidade Avançada, PWA Offline & Regra V3-09', run: runMedicalA11yPwaSelfTests },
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
