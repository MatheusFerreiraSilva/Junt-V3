import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  generateSampleStatementCSV,
  normalizeMerchantPattern,
  parseBankStatementFile,
  upsertLearnedMerchantRules,
} from './statementImportParser';

export function runStatementImportSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let allOk = true;

  const assert = (condition: boolean, label: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      allOk = false;
      results.push(`FAIL: ${label}`);
    }
  };

  const coupleState = createSeedSnapshot('couple_standard', '2026-12-14');
  const medState = createSeedSnapshot('medical_shift', '2026-12-14');

  // 1. Parser OFX completo com detecção de FITID repetido e crédito/débito
  const ofxContent = `
OFXHEADER:100
<OFX>
  <BANKMSGSRSV1>
    <STMTTRNRS>
      <STMTRS>
        <BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261213100000
            <TRNAMT>-185.40
            <FITID>FIT001
            <MEMO>FARMACIA SAO PAULO
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20261214100000
            <TRNAMT>1500.00
            <FITID>FIT002
            <MEMO>PIX CONSULTORIA
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261213100000
            <TRNAMT>-185.40
            <FITID>FIT001
            <MEMO>FARMACIA SAO PAULO
          </STMTTRN>
        </BANKTRANLIST>
      </STMTRS>
    </STMTTRNRS>
  </BANKMSGSRSV1>
</OFX>`;

  const ofxPreview = parseBankStatementFile({
    fileName: 'extrato_banco.ofx',
    content: ofxContent,
    state: coupleState,
    defaultScope: 'couple',
  });

  assert(ofxPreview.format === 'ofx', 'OFX detectado corretamente pelo conteúdo/extensão');
  assert(ofxPreview.parsedCount === 3, 'OFX extrai todos os 3 <STMTTRN>');
  assert(
    ofxPreview.candidates[0]?.amountCents === 18540 &&
      ofxPreview.candidates[0]?.type === 'expense' &&
      ofxPreview.candidates[0]?.suggestedCategoryId === 'cat_saude',
    'OFX converte -185.40 para expense 18540 centavos na categoria Saúde',
  );
  assert(
    ofxPreview.candidates[1]?.amountCents === 150000 &&
      ofxPreview.candidates[1]?.type === 'income',
    'OFX converte 1500.00 para income 150000 centavos',
  );
  assert(
    ofxPreview.candidates[2]?.isDuplicate === true &&
      ofxPreview.candidates[2]?.selected === false,
    'OFX bloqueia FITID repetido dentro do próprio arquivo',
  );

  // 2. CSV padrão vírgula e detecção de parcelamento (02/10)
  const commaCsv = [
    'date,title,amount',
    '2026-12-12,Restaurante Sabor,-64.50',
    '2026-12-13,MAGALU 02/10,-250.00',
    '2026-12-14,Transferencia entre contas propria,-500.00',
  ].join('\n');

  const csvPreview = parseBankStatementFile({
    fileName: 'nubank_dez.csv',
    content: commaCsv,
    state: coupleState,
    defaultScope: 'couple',
  });

  assert(csvPreview.format === 'csv', 'CSV com vírgula detectado');
  assert(csvPreview.parsedCount === 3, 'CSV com vírgula extrai 3 lançamentos');
  assert(
    csvPreview.candidates[0]?.suggestedCategoryId === 'cat_food' &&
      csvPreview.candidates[0]?.amountCents === 6450,
    'Restaurante Sabor categorizado em Alimentação com 6450 centavos',
  );
  assert(
    csvPreview.candidates[1]?.installmentInfo?.current === 2 &&
      csvPreview.candidates[1]?.installmentInfo?.total === 10,
    'Indicador de parcela 02/10 detectado em MAGALU 02/10',
  );
  assert(
    csvPreview.candidates[2]?.type === 'internal_transfer',
    'Transferência entre contas classificada como internal_transfer (Soma Zero)',
  );

  // 3. CSV de exemplo (couple_standard e medical_shift) com bloqueio automático de duplicidade
  const sampleCouple = generateSampleStatementCSV('couple_standard');
  const coupleSamplePreview = parseBankStatementFile({
    fileName: 'exemplo.csv',
    content: sampleCouple,
    state: coupleState,
    defaultScope: 'couple',
  });

  assert(
    coupleSamplePreview.parsedCount === 6 &&
      coupleSamplePreview.duplicateCount === 1 &&
      coupleSamplePreview.selectedCount === 5,
    'CSV de exemplo couple_standard bloqueia automaticamente 1 duplicidade (Supermercado Zona Sul 980,00)',
  );
  assert(
    coupleSamplePreview.candidates[4]?.installmentInfo?.current === 1 &&
      coupleSamplePreview.candidates[4]?.installmentInfo?.total === 4,
    'CSV de exemplo detecta PARC 1/4 corretamente',
  );

  const sampleMed = generateSampleStatementCSV('medical_shift');
  const medSamplePreview = parseBankStatementFile({
    fileName: 'exemplo_med.csv',
    content: sampleMed,
    state: medState,
    defaultScope: 'couple',
  });

  assert(
    medSamplePreview.duplicateCount === 1 &&
      medSamplePreview.candidates[0]?.isDuplicate === true,
    'CSV de exemplo medical_shift detecta duplicidade automática em Jantar pós-plantão iFood',
  );

  // 4. V2 (Protocolo CADÊNCIA): Normalização, aplicação automática de learnedMerchantCategories e upsert imutável
  const cleanedPattern = normalizeMerchantPattern('IFD*UBER DO BRASIL 12938');
  assert(
    cleanedPattern === 'UBER DO BRASIL',
    `normalizeMerchantPattern converte "IFD*UBER DO BRASIL 12938" em "UBER DO BRASIL" (obtido: ${cleanedPattern})`,
  );

  const initialRules =
    coupleState.household.settings.learnedMerchantCategories ?? [];
  const learnedRules = upsertLearnedMerchantRules(
    initialRules,
    [
      {
        description: 'PAG*CLINICA VIDA PLENA 02/10',
        categoryId: 'cat_saude',
        scope: 'partnerA',
      },
      {
        description: 'CLINICA VIDA PLENA 9941',
        categoryId: 'cat_saude',
        scope: 'partnerA',
      },
    ],
    '2026-12-15',
  );

  const clinicaRule = learnedRules.find(
    (r) => r.normalizedPattern === 'CLINICA VIDA PLENA',
  );
  assert(
    Boolean(clinicaRule) &&
      clinicaRule?.hitCount === 2 &&
      clinicaRule?.updatedAt === '2026-12-15',
    'upsertLearnedMerchantRules normaliza padrões equivalentes e incrementa hitCount sem mutação',
  );

  const learnedCsv = [
    'Data;Descricao;Valor',
    '15/12/2026;MP *CLINICA VIDA PLENA 4412;-320,00',
  ].join('\n');

  const learnedPreview = parseBankStatementFile({
    fileName: 'learned.csv',
    content: learnedCsv,
    state: {
      ...coupleState,
      household: {
        ...coupleState.household,
        settings: {
          ...coupleState.household.settings,
          learnedMerchantCategories: learnedRules,
        },
      },
    },
    defaultScope: 'couple',
  });

  assert(
    learnedPreview.candidates[0]?.suggestedCategoryId === 'cat_saude' &&
      learnedPreview.candidates[0]?.scope === 'partnerA' &&
      learnedPreview.candidates[0]?.matchedLearnedRule?.normalizedPattern ===
        'CLINICA VIDA PLENA',
    'parseBankStatementFile aplica categoria, escopo e matchedLearnedRule de learnedMerchantCategories',
  );

  return { passed: allOk, results };
}
