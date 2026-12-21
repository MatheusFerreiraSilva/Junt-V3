/**
 * Helpers puros de Prontidão de Release 1.0 & Diagnóstico Anônimo (Etapa V2-39).
 *
 * REGRAS INVIOLÁVEIS:
 * - Zero React, zero DOM, zero chamadas de rede.
 * - Zero PII, zero nomes, zero e-mail, zero householdId, zero saldos e zero API keys.
 * - Modo somente local e Copiloto offline são informativos (`info`) e NÃO impedem o Selo 1.0.
 */

import type { ProfileMode } from '../types/finance';

export const JUNTO_APP_VERSION = '1.0.0' as const;

export type ReadinessStatus = 'pass' | 'warn' | 'info';

export interface ReleaseReadinessInput {
  totalSuites: number;
  passedSuites: number;
  totalInvariants: number;
  passedInvariants: number;
  hasSwSupport: boolean;
  isOnline: boolean;
  firebaseConfigured: boolean;
  copilotMode: 'cloud_gemini' | 'offline_local';
  hasLocalBackupMeta: boolean;
  storageAvailable: boolean;
  profileMode: ProfileMode;
}

export interface ReleaseReadinessCheckItem {
  id:
    | 'suites'
    | 'invariants'
    | 'storage'
    | 'pwa_offline'
    | 'cloud_sync'
    | 'copilot'
    | 'privacy';
  label: string;
  status: ReadinessStatus;
  detail: string;
}

export interface ReleaseReadinessEvaluation {
  appVersion: typeof JUNTO_APP_VERSION;
  overallStatus: 'ready_1_0' | 'attention';
  headline: string;
  checks: ReleaseReadinessCheckItem[];
}

export interface AnonymousDiagnosticMeta {
  generatedAtIso: string;
  themeLabel: 'Warm Paper' | 'Obsidian Studio';
  hasSwSupport: boolean;
  isOnline: boolean;
  storageKB?: string;
}

export interface SensitiveTokenAuditResult {
  safe: boolean;
  matchedKinds: string[];
}

const SENSITIVE_PATTERNS: ReadonlyArray<{ kind: string; regex: RegExp }> = [
  { kind: 'google_api_key', regex: /\bAIza[0-9A-Za-z_-]{10,}\b/ },
  { kind: 'secret_api_key', regex: /\bsk-[0-9A-Za-z_-]{8,}\b/ },
  { kind: 'bearer_token', regex: /\bBearer\s+[A-Za-z0-9._~+/=-]{6,}/i },
  { kind: 'cpf', regex: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/ },
  { kind: 'email', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/ },
];

/**
 * Avalia os checks do Selo Juntô 1.0 usando apenas flags e contadores agregados (zero PII).
 */
export function evaluateReleaseReadinessChecks(
  input: ReleaseReadinessInput,
): ReleaseReadinessEvaluation {
  const suitesOk = input.totalSuites > 0 && input.passedSuites === input.totalSuites;
  const invariantsOk =
    input.totalInvariants > 0 && input.passedInvariants === input.totalInvariants;

  const checks: ReleaseReadinessCheckItem[] = [
    {
      id: 'suites',
      label: 'Suítes de Auto-Teste',
      status: suitesOk ? 'pass' : 'warn',
      detail: suitesOk
        ? `${input.passedSuites}/${input.totalSuites} aprovadas`
        : `${input.passedSuites}/${input.totalSuites} — revisar suíte pendente`,
    },
    {
      id: 'invariants',
      label: 'Leis Invioláveis',
      status: invariantsOk ? 'pass' : 'warn',
      detail: invariantsOk
        ? `${input.passedInvariants}/${input.totalInvariants} íntegras`
        : `${input.passedInvariants}/${input.totalInvariants} — revisar regra pendente`,
    },
    {
      id: 'storage',
      label: 'Armazenamento local',
      status: input.storageAvailable ? 'pass' : 'warn',
      detail: input.storageAvailable
        ? input.hasLocalBackupMeta
          ? 'Ativo no aparelho · backup disponível'
          : 'Ativo no aparelho'
        : 'Indisponível (modo restrito em memória)',
    },
    {
      id: 'pwa_offline',
      label: 'PWA / Offline',
      status: input.hasSwSupport ? 'pass' : 'info',
      detail: input.hasSwSupport
        ? input.isOnline
          ? 'Pronto para uso offline · conectado'
          : 'Operando offline com cache local'
        : 'Sem suporte a Service Worker neste navegador',
    },
    {
      id: 'cloud_sync',
      label: 'Sincronização em nuvem',
      status: input.firebaseConfigured ? 'pass' : 'info',
      detail: input.firebaseConfigured
        ? 'Configurado (isolamento por casa)'
        : 'Modo somente local (opcional)',
    },
    {
      id: 'copilot',
      label: 'Copiloto Juntô',
      status: input.copilotMode === 'cloud_gemini' ? 'pass' : 'info',
      detail:
        input.copilotMode === 'cloud_gemini'
          ? 'Conectado (com filtro educativo CVM)'
          : 'Modo offline determinístico (local)',
    },
    {
      id: 'privacy',
      label: 'Privacidade (zero PII em diagnóstico)',
      status: 'pass',
      detail: 'Sem nomes, e-mail, saldos, CPF ou chaves no relatório',
    },
  ];

  const ready = suitesOk && invariantsOk;

  return {
    appVersion: JUNTO_APP_VERSION,
    overallStatus: ready ? 'ready_1_0' : 'attention',
    headline: ready
      ? `Selo Juntô v${JUNTO_APP_VERSION}: pronto para uso diário`
      : `Juntô v${JUNTO_APP_VERSION}: atenção em verificação técnica`,
    checks,
  };
}

/**
 * Detecta tokens sensíveis (chaves de API, Bearer, CPF ou e-mail) antes de copiar texto.
 */
export function assertZeroSensitiveTokens(text: string): SensitiveTokenAuditResult {
  const safeText = typeof text === 'string' ? text : '';
  const matchedKinds: string[] = [];

  for (const pattern of SENSITIVE_PATTERNS) {
    if (pattern.regex.test(safeText)) {
      matchedKinds.push(pattern.kind);
    }
  }

  return {
    safe: matchedKinds.length === 0,
    matchedKinds,
  };
}

/**
 * Monta resumo técnico anônimo pronto para suporte/GitHub.
 * Garante ausência de nomes, e-mail, householdId, saldos e API keys.
 */
export function buildAnonymousDiagnosticReport(
  evaluation: ReleaseReadinessEvaluation,
  meta: AnonymousDiagnosticMeta,
): string {
  const datePart = meta.generatedAtIso.slice(0, 10) || 'sem-data';
  const lines: string[] = [
    `Juntô v${evaluation.appVersion} — Diagnóstico Técnico (sem dados pessoais)`,
    `Data: ${datePart}`,
    `Status geral: ${evaluation.overallStatus === 'ready_1_0' ? 'Pronto 1.0' : 'Atenção'}`,
    `Ambiente: ${meta.isOnline ? 'Online' : 'Offline'} | PWA: ${meta.hasSwSupport ? 'Suportado' : 'Sem SW'} | Tema: ${meta.themeLabel}`,
  ];

  if (meta.storageKB) {
    lines.push(`Armazenamento local estimado: ${meta.storageKB} KB`);
  }

  lines.push('--- Checks ---');
  for (const check of evaluation.checks) {
    const tag =
      check.status === 'pass'
        ? '[OK]'
        : check.status === 'warn'
          ? '[ATENCAO]'
          : '[INFO]';
    lines.push(`${tag} ${check.label}: ${check.detail}`);
  }

  const report = lines.join('\n');
  const audit = assertZeroSensitiveTokens(report);
  if (!audit.safe) {
    throw new Error(
      `Relatório diagnóstico bloqueado por conter padrão sensível (${audit.matchedKinds.join(', ')}).`,
    );
  }
  return report;
}
