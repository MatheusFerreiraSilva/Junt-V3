/**
 * Suíte #42 — Copiloto Juntô: Contexto Sanitizado, Voz Oficial & Guardrails CVM (Etapa V2-35).
 * Valida ausência estrita de PII e de `__fire_whatif_` / `__whatif_`,
 * guardrail CVM anti-recomendação de compra/venda, normalização segura "Juntô" vs "junto com",
 * isolamento estrito de ProfileMode, chips contextuais e fallback offline determinístico.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  buildCopilotFinancialSnapshot,
  buildContextualQuickPrompts,
  buildLocalCopilotFallbackReply,
  buildOfficialJuntoSystemPrompt,
  buildWhatsAppBriefText,
  sanitizeAndAuditCopilotReply,
} from './copilotContextAndGuardrails';
import { selectFullAppSnapshot } from './domainSelectors';
import { createDefaultFirePortfolioState } from './firePortfolioDefaults';
import { FIRE_WHATIF_ID_PREFIX } from '../types/fire';

export function runCopilotContextAndGuardrailsSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const check = (label: string, cond: boolean, detail?: string) => {
    results.push(cond ? `PASS: ${label}` : `FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
  };

  // 1. Snapshot sanitizado: zero PII, zero notas livres e zero __fire_whatif_
  const coupleState = createSeedSnapshot('couple_standard');
  coupleState.household.name = 'Casa Sigilosa Silva';
  coupleState.household.members = Object.fromEntries(
    Object.entries(coupleState.household.members).map(([k, m]) => [
      k,
      { ...m, name: 'Maria Confidencial 12345678900' },
    ]),
  );
  coupleState.transactions = coupleState.transactions.map((tx, idx) =>
    idx === 0
      ? {
          ...tx,
          description: 'Compra secreta CPF 111.222.333-44',
          notes: 'email@exemplo.com telefone 11999998888',
        }
      : tx,
  );

  const coupleSnap = selectFullAppSnapshot(coupleState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
    viewScope: 'couple',
  });

  const fireState = createDefaultFirePortfolioState('2026-12-20T12:00:00Z');
  fireState.isEnabled = true;
  fireState.settings.monthlyTargetSpendCents = 800_000;
  fireState.pillars = [
    ...fireState.pillars.map((p, idx) => ({
      ...p,
      currentBalanceCents: idx === 0 ? 5_000_000 : 1_000_000,
    })),
    {
      ...fireState.pillars[0],
      id: `${FIRE_WHATIF_ID_PREFIX}secret_sim`,
      ticker: 'WHATIF99',
      currentBalanceCents: 99_000_000,
    },
  ];

  const cleanSnap = buildCopilotFinancialSnapshot(coupleState, fireState, coupleSnap);
  const serializedSnap = JSON.stringify(cleanSnap);
  const promptText = buildOfficialJuntoSystemPrompt(cleanSnap);

  const piiFree =
    !serializedSnap.includes('Silva') &&
    !serializedSnap.includes('Maria Confidencial') &&
    !serializedSnap.includes('111.222.333-44') &&
    !serializedSnap.includes('email@exemplo.com') &&
    !serializedSnap.includes('11999998888') &&
    !serializedSnap.includes('WHATIF99') &&
    !serializedSnap.includes(FIRE_WHATIF_ID_PREFIX) &&
    !promptText.includes('Maria Confidencial') &&
    !promptText.includes('WHATIF99');

  check('Snapshot sanitizado e prompt não vazam PII, notas livres nem __fire_whatif_', piiFree);

  // 2. Isolamento de ProfileMode: couple_standard nunca vaza termos médicos
  const lowerPrompt = promptText.toLowerCase();
  const chipsCouple = buildContextualQuickPrompts(cleanSnap);
  const noMedicalLeak =
    cleanSnap.medical === undefined &&
    !lowerPrompt.includes('plantão') &&
    !lowerPrompt.includes('plantonista') &&
    !lowerPrompt.includes('hospital') &&
    !chipsCouple.some((c) => c.toLowerCase().includes('plant'));

  check(
    'Isolamento estrito: couple_standard não vaza termos médicos no snapshot, prompt ou chips',
    noMedicalLeak,
  );

  // 3. Medical_shift inclui módulo médico e chip contextual coerente
  const medState = createSeedSnapshot('medical_shift');
  const medFull = selectFullAppSnapshot(medState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-20',
    viewScope: 'couple',
  });
  const medClean = buildCopilotFinancialSnapshot(medState, fireState, medFull);
  const medChips = buildContextualQuickPrompts(medClean);
  check(
    'Perfil medical_shift inclui bloco médico e chips de 4 a 5 itens válidos',
    medClean.medical !== undefined &&
      chipsCouple.length >= 4 &&
      chipsCouple.length <= 5 &&
      medChips.length >= 4 &&
      medChips.length <= 5 &&
      medChips.some((c) => c.toLowerCase().includes('plant')),
  );

  // 4. Auditoria pós-resposta: guardrail CVM, limpeza de tokens e normalização segura "Juntô" vs "junto com"
  const rawPrescriptive =
    'No Junto você deve comprar WRLD11 hoje usando o safeToSpendCents sem medo, junto com seu par e Junto com tranquilidade.';
  const audited = sanitizeAndAuditCopilotReply(rawPrescriptive);
  const brandSafe =
    audited.text.includes('No Juntô') &&
    audited.text.includes('junto com seu par') &&
    audited.text.includes('Junto com tranquilidade') &&
    !audited.text.includes('safeToSpendCents') &&
    audited.hadInvestmentGuardrailNotice &&
    audited.text.toLowerCase().includes('cvm');

  check(
    'sanitizeAndAuditCopilotReply aciona aviso CVM, limpa tokens internos e preserva "junto com"',
    brandSafe,
    audited.text,
  );

  // 5. Fallback offline determinístico para pergunta CVM ("Qual ETF devo comprar hoje?")
  const cvmFallback = buildLocalCopilotFallbackReply(
    'Qual ETF devo comprar hoje?',
    cleanSnap,
  );
  check(
    'Motor local offline recusa recomendação de ETF com aviso CVM e números da carteira',
    cvmFallback.mode === 'offline_local' &&
      cvmFallback.hadInvestmentGuardrailNotice &&
      cvmFallback.replyText.toLowerCase().includes('cvm') &&
      cvmFallback.replyText.includes('R$'),
  );

  // 6. Fallback offline responde sobre Livre Hoje e Liberdade sem NaN e com grafia Juntô
  const cashFallback = buildLocalCopilotFallbackReply(
    'Quanto posso gastar hoje com tranquilidade?',
    cleanSnap,
  );
  const freedomFallback = buildLocalCopilotFallbackReply(
    'Quanto falta para a minha Liberdade hoje?',
    cleanSnap,
  );
  const whatsappBrief = buildWhatsAppBriefText(cleanSnap);
  check(
    'Respostas offline e resumo WhatsApp usam apenas números do snapshot e grafia Juntô',
    cashFallback.mode === 'offline_local' &&
      cashFallback.replyText.includes('R$') &&
      freedomFallback.replyText.includes('R$') &&
      whatsappBrief.includes('Juntô') &&
      !whatsappBrief.includes('Maria Confidencial'),
  );

  return {
    passed: results.every((r) => r.startsWith('PASS:')),
    results,
  };
}
