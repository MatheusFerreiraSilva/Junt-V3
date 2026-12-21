import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  buildCopilotFinancialSnapshot,
  buildWhatsAppBriefText,
} from './copilotContextAndGuardrails';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  buildLiveAnnouncement,
  getChunkFallbackCopy,
  getNextRovingIndex,
  isDynamicImportChunkError,
  LAZY_MODULE_REGISTRY,
  shouldReduceMotionFromMedia,
} from './perfAndA11yHelpers';

export function runPerfAndA11yContractsSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  const check = (condition: boolean, label: string) => {
    results.push(`${condition ? 'PASS' : 'FAIL'}: ${label}`);
  };

  // 1. Detecção de erros de chunk dinâmico (Chrome, Firefox, Safari)
  check(
    isDynamicImportChunkError(new Error('ChunkLoadError: Loading chunk 12 failed.')),
    'Reconhece ChunkLoadError clássico',
  );
  check(
    isDynamicImportChunkError(
      new TypeError('Failed to fetch dynamically imported module: https://app/assets/x.js'),
    ),
    'Reconhece erro dinâmico do Chrome/Vite',
  );
  check(
    isDynamicImportChunkError(new Error('Importing a module script failed.')),
    'Reconhece erro dinâmico do Safari',
  );
  check(
    isDynamicImportChunkError(new Error('error loading dynamically imported module')),
    'Reconhece erro dinâmico do Firefox',
  );
  check(
    !isDynamicImportChunkError(new TypeError('Cannot read properties of undefined (reading foo)')),
    'Não confunde TypeError comum de lógica com erro de chunk',
  );
  check(!isDynamicImportChunkError(null), 'Ignora valores nulos com segurança');

  // 2. Mensagens calmas de recuperação offline vs nova versão
  const offlineCopy = getChunkFallbackCopy(true);
  const updateCopy = getChunkFallbackCopy(false);
  check(
    offlineCopy.tone === 'offline' && offlineCopy.title.toLowerCase().includes('internet'),
    'Copy offline orienta conexão na primeira abertura',
  );
  check(
    updateCopy.tone === 'update' && updateCopy.title.includes('Juntô'),
    'Copy de atualização usa grafia oficial Juntô',
  );
  check(
    !/stacktrace|exception|undefined|at\s+\w+\s*\(/.test(
      `${offlineCopy.description} ${updateCopy.description}`.toLowerCase(),
    ),
    'Zero stacktrace ou jargão cru nas mensagens de fallback',
  );

  // 3. Navegação roving index (teclado)
  check(getNextRovingIndex(0, 'ArrowRight', 4) === 1, 'ArrowRight avança 0 -> 1');
  check(getNextRovingIndex(3, 'ArrowRight', 4, true) === 0, 'ArrowRight com loop volta ao início');
  check(getNextRovingIndex(3, 'ArrowRight', 4, false) === 3, 'ArrowRight sem loop trava no fim');
  check(getNextRovingIndex(0, 'ArrowLeft', 4, true) === 3, 'ArrowLeft com loop vai para o fim');
  check(getNextRovingIndex(2, 'Home', 4) === 0, 'Home vai para índice 0');
  check(getNextRovingIndex(1, 'End', 4) === 3, 'End vai para último índice');
  check(getNextRovingIndex(0, 'ArrowRight', 0) === 0, 'total === 0 retorna 0 sem NaN');

  // 4. Precedência de movimento reduzido
  check(
    shouldReduceMotionFromMedia(true, 'full') === true,
    'prefers-reduced-motion do sistema sempre vence preferência full',
  );
  check(
    shouldReduceMotionFromMedia(false, 'reduce') === true,
    'Preferência reduce do app ativa movimento reduzido',
  );
  check(
    shouldReduceMotionFromMedia(false, 'system') === false,
    'Sistema sem reduce mantém animações suaves',
  );

  // 5. Registro canônico de módulos lazy
  const ids = LAZY_MODULE_REGISTRY.map((m) => m.id);
  const uniqueIds = new Set(ids);
  check(uniqueIds.size === ids.length && ids.length >= 10, 'LAZY_MODULE_REGISTRY tem IDs únicos');
  const nonMedicalLabels = LAZY_MODULE_REGISTRY.filter((m) => m.id !== 'medical_career')
    .map((m) => m.label.toLowerCase())
    .join(' ');
  check(
    !/plantão|fator r|carnê-leão|hospital/.test(nonMedicalLabels),
    'Zero termo médico fora do módulo medical_career no registro lazy',
  );

  // 6. Anúncios aria-live concisos
  const liveMsg = buildLiveAnnouncement({ action: 'loading', contextLabel: 'Fluxo' });
  check(liveMsg.includes('Carregando') && liveMsg.includes('Fluxo'), 'Anúncio aria-live claro e curto');

  // 7. Regressão pós-Rodada 6: buildWhatsAppBriefText sem PII
  const seed = createSeedSnapshot('couple_standard');
  const fullSnap = selectFullAppSnapshot(seed, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });
  const cleanSnap = buildCopilotFinancialSnapshot(seed, undefined, fullSnap);
  const brief = buildWhatsAppBriefText(cleanSnap);
  check(brief.includes('Resumo Juntô'), 'buildWhatsAppBriefText preserva voz oficial Juntô');
  check(
    !brief.includes(seed.household.name) && !/@/.test(brief),
    'buildWhatsAppBriefText não vaza nome da casa nem e-mail',
  );

  return {
    passed: results.every((r) => r.startsWith('PASS:')),
    results,
  };
}
