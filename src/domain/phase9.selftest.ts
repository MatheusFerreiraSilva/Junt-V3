import { createSeedSnapshot } from '../data/seedHouseholdData';
import { parseOmniInputText } from './omniInputParser';

export interface Phase9SelfTestReport {
  passed: boolean;
  results: string[];
}

function assertCondition(
  condition: boolean,
  label: string,
  results: string[],
): boolean {
  console.assert(condition, `[Phase9 SelfTest] FALHA: ${label}`);
  if (condition) {
    results.push(`PASS: ${label}`);
    return true;
  }
  results.push(`FAIL: ${label}`);
  return false;
}

export function runPhase9SelfTests(): Phase9SelfTestReport {
  const results: string[] = [];
  let allPassed = true;

  const check = (condition: boolean, label: string): void => {
    if (!assertCondition(condition, label, results)) {
      allPassed = false;
    }
  };

  const medState = createSeedSnapshot('medical_shift', '2026-12-14');
  const soloState = createSeedSnapshot('couple_standard', '2026-12-14');
  soloState.household.profileMode = 'individual_solo';

  // 1. Parcelado no crédito com cartão + rateio casal
  const parcelDraft = parseOmniInputText(
    'Mercado 240,50 credito nubank 2x 50/50',
    medState,
    'couple',
  );
  check(
    parcelDraft.entryKind === 'installment_purchase' &&
      parcelDraft.amountCents === 24050 &&
      parcelDraft.installmentCount === 2 &&
      parcelDraft.paymentMethod === 'credit' &&
      parcelDraft.suggestedCategoryId === 'cat_food' &&
      parcelDraft.suggestedCreditCardId === 'card_nu_ultra' &&
      parcelDraft.scope === 'couple' &&
      parcelDraft.description === 'Mercado',
    'Parser NLP: "Mercado 240,50 credito nubank 2x 50/50" extrai parcelamento único, centavos, cartão e escopo',
  );

  // 2. Plantão médico noturno
  const shiftDraft = parseOmniInputText(
    'Plantao Santa Casa 1200 noturno',
    medState,
    'couple',
  );
  check(
    shiftDraft.entryKind === 'medical_shift' &&
      shiftDraft.amountCents === 120000 &&
      shiftDraft.shiftHours === 12 &&
      shiftDraft.shiftType === 'night_12h' &&
      shiftDraft.hospitalName === 'Santa Casa',
    'Parser NLP: "Plantao Santa Casa 1200 noturno" extrai plantão 12h noturno e valor bruto em centavos',
  );

  // 3. Receita abreviada com "k"
  const incomeDraft = parseOmniInputText('Salario 6.5k', medState, 'couple');
  check(
    incomeDraft.entryKind === 'income' &&
      incomeDraft.amountCents === 650000 &&
      incomeDraft.description.toLowerCase().includes('sal'),
    'Parser NLP: "Salario 6.5k" reconhece receita e converte 6.5k em 650000 centavos',
  );

  // 4. Transferência interna & Aporte em Pote
  const transferDraft = parseOmniInputText(
    'Transferencia entre contas 500 pix',
    medState,
    'couple',
  );
  const potDraft = parseOmniInputText(
    'Aporte escudo 1.500,00',
    medState,
    'couple',
  );
  check(
    transferDraft.entryKind === 'internal_transfer' &&
      transferDraft.amountCents === 50000 &&
      potDraft.entryKind === 'pot_movement' &&
      potDraft.amountCents === 150000,
    'Parser NLP: reconhece transferência interna e aporte no Escudo (Protocolo X)',
  );

  // 5. Modo individual_solo força scope = 'partnerA' mesmo com palavra-chave de casal
  const soloDraft = parseOmniInputText(
    'Uber 45.90 casal',
    soloState,
    'couple',
  );
  check(
    soloDraft.scope === 'partnerA' &&
      soloDraft.amountCents === 4590 &&
      soloDraft.suggestedCategoryId === 'cat_transporte',
    'Parser NLP: em individual_solo força scope partnerA e mapeia Transporte',
  );

  return {
    passed: allPassed,
    results,
  };
}
