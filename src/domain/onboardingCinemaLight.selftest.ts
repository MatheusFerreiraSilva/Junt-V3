import {
  buildOnboardingSummaryLabels,
  createDefaultOnboardingDraft,
  estimateOnboardingCompletionSeconds,
  ONBOARDING_STEPS,
  sanitizeOnboardingDraft,
  validateOnboardingStep,
} from './onboardingCinemaLightHelpers';

export function runOnboardingCinemaLightSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const check = (condition: boolean, label: string) => {
    results.push(`${condition ? 'PASS' : 'FAIL'}: ${label}`);
  };

  // 1. Default neutro (sem nome pessoal hardcoded, sem modo médico forçado)
  const def = createDefaultOnboardingDraft();
  check(def.step === 'identity', 'Default inicia no passo identity');
  check(def.profileMode === 'general', 'Default é foco neutro general');
  check(def.startMode === 'clean_slate', 'Default é começar do zero (clean_slate)');
  check(def.partnerOneLabel === '', 'Sem nome pessoal hardcoded em partnerOneLabel');
  check(def.partnerTwoLabel === '', 'Sem nome pessoal hardcoded em partnerTwoLabel');
  check(def.enableFireModule === false, 'Módulo Liberdade/FIRE começa opcional (false)');

  // 2. Exatamente 3 passos e estimativa <= 60s
  check(ONBOARDING_STEPS.length === 3, 'Onboarding Cinema Light tem exatamente 3 passos');
  check(
    estimateOnboardingCompletionSeconds(def) <= 60 &&
      estimateOnboardingCompletionSeconds({
        ...def,
        isCoupleMode: true,
        enableFireModule: true,
      }) <= 60,
    'Estimativa de conclusão permanece <= 60 segundos',
  );

  // 3. Sanitização & limite de 24 chars sem bloquear quem quer avançar
  const validated = validateOnboardingStep({
    ...def,
    isCoupleMode: true,
    partnerOneLabel: '  <b>Alex   SuperNomeMuitoLongoMesmo</b>  ',
    partnerTwoLabel: '',
  });
  check(validated.isValid === true, 'Validação nunca bloqueia avanço rápido');
  check(
    !validated.sanitizedDraft.partnerOneLabel.includes('<b>') &&
      validated.sanitizedDraft.partnerOneLabel.length <= 24,
    'Remove HTML e aplica limite de 24 caracteres',
  );
  check(
    validated.resolvedPartnerTwo === 'Seu par',
    'Usa rótulo neutro "Seu par" quando apelido fica em branco',
  );
  check(
    validated.resolvedProfileMode === 'couple_standard',
    'Casal + foco general resolve para couple_standard',
  );

  // 4. Proteção contra __proto__, constructor, prototype, JSON inválido e step inválido
  const protoAttempt = sanitizeOnboardingDraft(
    '{"__proto__":{"polluted":true},"step":"invalid","theme":"light"}',
  );
  check(protoAttempt.step === 'identity', 'Rejeita JSON com __proto__ retornando default seguro');
  check(
    ({} as Record<string, unknown>).polluted === undefined,
    'Nenhuma poluição de protótipo após sanitizeOnboardingDraft',
  );
  const badJson = sanitizeOnboardingDraft('{not-json');
  check(badJson.step === 'identity' && badJson.startMode === 'clean_slate', 'JSON inválido cai no fallback seguro');
  const unknownStep = sanitizeOnboardingDraft({ step: 'step_99', profileMode: 'medical' });
  check(unknownStep.step === 'identity', 'Step desconhecido volta para identity');
  check(unknownStep.profileMode === 'medical', 'Preserva foco médico explícito');

  // 5. Voz oficial Juntô sem jargão técnico nem termo médico quando general
  const summaryGeneral = buildOnboardingSummaryLabels(def);
  const combinedGeneral = `${summaryGeneral.headline} ${summaryGeneral.subline} ${summaryGeneral.focusLabel}`.toLowerCase();
  check(summaryGeneral.headline.includes('Juntô'), 'Headline usa grafia oficial Juntô');
  check(
    !/plantão|plantões|fator r|carnê-leão|hospital|crm/.test(combinedGeneral),
    'Zero termo médico quando profileMode === general',
  );
  check(
    !/\bbps\b|\bcents\b|safetospend/.test(combinedGeneral),
    'Zero jargão técnico no resumo do onboarding',
  );

  // 6. Quando foco é medical, ativa descrição médica corretamente
  const summaryMedical = buildOnboardingSummaryLabels({
    ...def,
    profileMode: 'medical',
  });
  check(
    summaryMedical.focusLabel.toLowerCase().includes('médic'),
    'Resumo reflete foco médico apenas quando selecionado',
  );

  return {
    passed: results.every((r) => r.startsWith('PASS:')),
    results,
  };
}
