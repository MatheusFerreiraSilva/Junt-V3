import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runFamilyPoolUiContractsSelfTests } from './familyPoolUiContracts.selftest';
import { buildSplitEditorSummary, getHouseholdModeCopy } from './familyPoolViewHelpers';

const UI_FILES_UNDER_CONTRACT = [
  'src/components/couple/PartnerEqualizationCard.tsx',
  'src/components/couple/HouseholdSettingsPanel.tsx',
  'src/components/couple/CoupleSyncView.tsx',
  'src/components/couple/CoupleAgreementsBoard.tsx',
  'src/components/couple/CoupleAgreementsView.tsx',
  'src/components/couple/CopilotWhatsAppCard.tsx',
  'src/components/couple/closing/ActsCoupleIntentionAndSeal.tsx',
  'src/components/flow/UnifiedLedgerList.tsx',
  'src/components/omni/SplitPaymentEditor.tsx',
  'src/domain/familyPoolViewHelpers.ts',
];

const FORBIDDEN_UI_TEXT_PATTERNS: RegExp[] = [
  /rateio proporcional/i,
  /acerto de contas/i,
  /você deve/i,
  /quem pagou mais/i,
  /saldo devedor entre parceiros/i,
  /equalização/i,
];

function extractQuotedAndJsxText(source: string): string {
  const withoutComments = source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^\s*\/\/.*$/gm, ' ');
  const strings: string[] = [];
  const stringRegex = /(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
  let match: RegExpExecArray | null;
  while ((match = stringRegex.exec(withoutComments)) !== null) {
    strings.push(match[2]);
  }
  const jsxTextRegex = />\s*([^<>{}\n][^<>{}]*)\s*</g;
  while ((match = jsxTextRegex.exec(withoutComments)) !== null) {
    strings.push(match[1]);
  }
  return strings.join('\n');
}

test('Suite #51 (browser-safe) passes 100%', () => {
  const report = runFamilyPoolUiContractsSelfTests();
  assert.equal(report.passed, true, report.results.join('\n'));
});

test('SplitPaymentEditor helper prevents unbalanced zero or < 2 banks', () => {
  const single = buildSplitEditorSummary(10_000, [
    { accountId: 'a1', amountCents: 10_000 },
  ]);
  assert.equal(single.isBalanced, false);
  const ok = buildSplitEditorSummary(10_000, [
    { accountId: 'a1', amountCents: 4_000 },
    { accountId: 'a2', amountCents: 6_000 },
  ]);
  assert.equal(ok.isBalanced, true);
  assert.equal(ok.normalizedLegs.length, 2);
});

test('Edited Dinheiro da Família UI files follow Protocolo Refino V3-05 copy contract', () => {
  const root = process.cwd();
  const visibleTexts: string[] = [];

  for (const relPath of UI_FILES_UNDER_CONTRACT) {
    const absPath = path.join(root, relPath);
    const content = fs.readFileSync(absPath, 'utf8');
    visibleTexts.push(extractQuotedAndJsxText(content));
  }

  const allText = visibleTexts.join('\n');
  for (const pattern of FORBIDDEN_UI_TEXT_PATTERNS) {
    assert.equal(
      pattern.test(allText),
      false,
      `Termo proibido ${pattern} encontrado em cópia visível`,
    );
  }

  const partnerCardContent = fs.readFileSync(
    path.join(root, 'src/components/couple/PartnerEqualizationCard.tsx'),
    'utf8',
  );
  assert.equal(
    partnerCardContent.includes('Em qual banco está o dinheiro hoje'),
    true,
  );
  assert.equal(
    partnerCardContent.includes('Voltar ao Dinheiro da Família'),
    true,
  );
  assert.equal(
    getHouseholdModeCopy('family_pool', 'couple_standard').title,
    'Dinheiro da Família',
  );
});
