/**
 * Suíte #61 — Etapa V3-15: Modo Médico, Acessibilidade Avançada, Polimento PWA Offline
 * e Fila sob Demanda (Regra V3-09). Zero jsdom, 100% determinística.
 */

import { createSeedSnapshot } from '../data/seedHouseholdData';
import {
  DEFAULT_A11Y_PREFERENCES,
  MAX_OFFLINE_QUEUE_ITEMS,
  MEDICAL_A11Y_PWA_COPY,
  SW_BYPASS_HOSTS,
  SW_CACHE_VERSION,
  buildA11yDocumentAttributes,
  buildMedicalReadinessSummary,
  buildOfflineQueueStatusView,
  compactOfflineQueueEntries,
  evaluateSwUpdateState,
  getA11yPrefSummaryLabel,
  isCacheableViteAssetPath,
  isValidLocalDateStrict,
  normalizeA11yPreferences,
  parseManifestShortcutAction,
  readA11yPreferences,
  resolveEffectiveMotionMode,
  saveA11yPreferences,
  shouldBypassSwRequestPolicy,
} from './medicalA11yPwaHelpers';
import { auditMedicalA11yPwaRule } from './runtimeInvariantAudit';

const FORBIDDEN_REFINO_TERMS = [
  'offline_queued',
  'skip_waiting',
  'sw.js',
  'last-write-wins',
  'basis points',
  'bps',
  'completed_pending',
  'safetospend',
] as const;

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
}

export function runMedicalA11yPwaSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];
  let passed = true;

  const check = (condition: boolean, label: string, detail?: string) => {
    if (condition) {
      results.push(`PASS: ${label}`);
    } else {
      passed = false;
      results.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    }
  };

  // 1. Isolamento estrito do Modo Médico fora de medical_shift
  const coupleSeed = createSeedSnapshot('couple_standard', '2026-12-21');
  const soloSeed = {
    ...coupleSeed,
    household: { ...coupleSeed.household, profileMode: 'individual_solo' as const },
  };
  const coupleMed = buildMedicalReadinessSummary({
    household: coupleSeed.household,
    shifts: coupleSeed.medicalShifts,
    careerCosts: coupleSeed.careerCosts,
    targetMonth: '2026-12',
    todayLocal: '2026-12-21',
  });
  const soloMed = buildMedicalReadinessSummary({
    household: soloSeed.household,
    shifts: soloSeed.medicalShifts,
    careerCosts: soloSeed.careerCosts,
    targetMonth: '2026-12',
    todayLocal: '2026-12-21',
  });
  check(
    !coupleMed.enabled &&
      !soloMed.enabled &&
      coupleMed.safeToSpendImpactCents === 0 &&
      soloMed.safeToSpendImpactCents === 0 &&
      !coupleMed.headline.toLowerCase().includes('plant'),
    '1. Modo Médico permanece oculto e isolado fora de medical_shift',
  );

  // 2. Resumo médico determinístico, Object.freeze-safe e zero impacto no Livre Hoje
  const medSeed = deepFreeze(createSeedSnapshot('medical_shift', '2026-12-21'));
  const medSummary = buildMedicalReadinessSummary({
    household: medSeed.household,
    shifts: medSeed.medicalShifts,
    careerCosts: medSeed.careerCosts,
    targetMonth: '2026-12',
    todayLocal: '2026-12-21',
  });
  check(
    medSummary.enabled &&
      medSummary.safeToSpendImpactCents === 0 &&
      Number.isInteger(medSummary.openReceivablesCents) &&
      Number.isInteger(medSummary.taxReserveRatioBps) &&
      medSummary.taxReserveRatioBps >= 0 &&
      medSummary.taxReserveRatioBps <= 10_000 &&
      !Object.is(medSummary.receivedNetCents, -0) &&
      !Object.is(medSummary.openReceivablesCents, -0),
    '2. Resumo médico usa inteiros finitos sem mutar entradas e mantém impacto zero no Livre Hoje',
  );

  // 3. Datas locais estritas (ano bissexto e virada de ano)
  check(
    isValidLocalDateStrict('2026-12-31') &&
      isValidLocalDateStrict('2028-02-29') &&
      !isValidLocalDateStrict('2027-02-29') &&
      !isValidLocalDateStrict('2026-13-01') &&
      !isValidLocalDateStrict('2026-02-30'),
    '3. Validação de calendário civil local aceita bissexto 2028-02-29 e rejeita 2027-02-29',
  );

  // 4. Acessibilidade: normalização, OS precedence e storage seguro
  const badPrefs = normalizeA11yPreferences({
    highContrast: 'yes',
    fontScale: 'huge',
    motionOverride: 'hyper',
    focusHighlightStrong: true,
  });
  const attrs = buildA11yDocumentAttributes({
    highContrast: true,
    fontScale: 'large',
    motionOverride: 'reduce',
    focusHighlightStrong: true,
  });
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  const savedOk = saveA11yPreferences(
    { highContrast: true, fontScale: 'comfortable', motionOverride: 'reduce', focusHighlightStrong: false },
    mockStorage,
  );
  const loaded = readA11yPreferences(mockStorage);
  const summaryLabel = getA11yPrefSummaryLabel(loaded);

  check(
    badPrefs.highContrast === false &&
      badPrefs.fontScale === 'normal' &&
      badPrefs.motionOverride === 'system' &&
      badPrefs.focusHighlightStrong === true &&
      resolveEffectiveMotionMode(true, 'full') === 'reduce' &&
      resolveEffectiveMotionMode(false, 'full') === 'full' &&
      resolveEffectiveMotionMode(false, 'reduce') === 'reduce' &&
      attrs['data-a11y-contrast'] === 'high' &&
      attrs['data-a11y-scale'] === 'large' &&
      savedOk &&
      loaded.fontScale === 'comfortable' &&
      summaryLabel.includes('Alto contraste'),
    '4. Preferências de acessibilidade normalizam entradas e respeitam precedência do sistema',
  );

  // 5. Compactação conservativa da fila offline + limite MAX_OFFLINE_QUEUE_ITEMS
  const rawQueue = deepFreeze([
    { householdId: 'h1', queuedAt: '2026-12-20T10:00:00Z', snapshot: { v: 1 } },
    { householdId: 'h2', queuedAt: '2026-12-20T11:00:00Z', snapshot: { v: 1 } },
    { householdId: 'h1', queuedAt: '2026-12-21T09:00:00Z', snapshot: { v: 2 } },
    { householdId: '   ', queuedAt: '2026-12-21T10:00:00Z', snapshot: { v: 0 } },
  ]);
  const compacted = compactOfflineQueueEntries(rawQueue, 10);
  const overflowQueue = Array.from({ length: MAX_OFFLINE_QUEUE_ITEMS + 5 }, (_, i) => ({
    householdId: `hh_${i}`,
    queuedAt: `2026-12-21T10:${String(i % 60).padStart(2, '0')}:00Z`,
  }));
  const capped = compactOfflineQueueEntries(overflowQueue);

  check(
    compacted.keptCount === 2 &&
      compacted.compactedCount === 1 &&
      compacted.droppedCount === 1 &&
      compacted.entries[1]?.householdId === 'h1' &&
      (compacted.entries[1]?.snapshot as { v: number }).v === 2 &&
      capped.keptCount === MAX_OFFLINE_QUEUE_ITEMS &&
      capped.droppedCount === 5 &&
      capped.reachedLimit === true,
    '5. Fila offline deduplica por casa mantendo a cópia mais recente e respeita o limite máximo',
  );

  // 6. Política de cache e bypass do Service Worker + estados de atualização
  const bypassAllHosts = SW_BYPASS_HOSTS.every((host) =>
    shouldBypassSwRequestPolicy({
      method: 'GET',
      hasAuthorization: false,
      urlOrigin: 'https://junto.app',
      selfOrigin: 'https://junto.app',
      hostname: host,
    }),
  );
  const bypassAuthAndPost =
    shouldBypassSwRequestPolicy({
      method: 'POST',
      hasAuthorization: false,
      urlOrigin: 'https://junto.app',
      selfOrigin: 'https://junto.app',
      hostname: 'junto.app',
    }) &&
    shouldBypassSwRequestPolicy({
      method: 'GET',
      hasAuthorization: true,
      urlOrigin: 'https://junto.app',
      selfOrigin: 'https://junto.app',
      hostname: 'junto.app',
    }) &&
    shouldBypassSwRequestPolicy({
      method: 'GET',
      hasAuthorization: false,
      urlOrigin: 'https://evil.example',
      selfOrigin: 'https://junto.app',
      hostname: 'evil.example',
    });
  const swWaiting = evaluateSwUpdateState({
    supported: true,
    isOnline: true,
    hasWaitingWorker: true,
    hasActiveController: true,
  });
  const swOffline = evaluateSwUpdateState({
    supported: true,
    isOnline: false,
    hasWaitingWorker: false,
    hasActiveController: true,
  });
  const swUnsupported = evaluateSwUpdateState({
    supported: false,
    isOnline: true,
    hasWaitingWorker: false,
    hasActiveController: false,
  });
  const queueViewOnlineEmpty = buildOfflineQueueStatusView({
    isOnline: true,
    queueEntries: [],
    swState: evaluateSwUpdateState({
      supported: true,
      isOnline: true,
      hasWaitingWorker: false,
      hasActiveController: true,
    }),
  });
  const queueViewWaiting = buildOfflineQueueStatusView({
    isOnline: true,
    queueEntries: rawQueue.slice(0, 3),
    swState: swWaiting,
  });

  check(
    SW_CACHE_VERSION === 'junto-v1.0.2' &&
      bypassAllHosts &&
      bypassAuthAndPost &&
      isCacheableViteAssetPath('/assets/index-abc123.js') &&
      isCacheableViteAssetPath('/assets/style-abc123.css') &&
      !isCacheableViteAssetPath('/api/data.json') &&
      swWaiting.canApplyUpdate &&
      swOffline.state === 'offline_ready' &&
      swUnsupported.state === 'unsupported' &&
      !queueViewOnlineEmpty.shouldShowBanner &&
      queueViewWaiting.shouldShowBanner &&
      queueViewWaiting.canCompact &&
      queueViewWaiting.canApplyUpdate &&
      parseManifestShortcutAction('?action=omni') === 'omni' &&
      parseManifestShortcutAction('?action=other') === null,
    '6. Service Worker valida bypass estrito, assets hash Vite, estados offline e atalho ?action=omni',
  );

  // 7. Regra V3-09 em runtimeInvariantAudit (passa válido e detecta violação sintética)
  const validAudit = auditMedicalA11yPwaRule({
    medicalSummary: medSummary,
    profileMode: 'medical_shift',
    a11yPrefs: { ...DEFAULT_A11Y_PREFERENCES },
    osPrefersReducedMotion: true,
    queueEntries: compacted.entries,
  });
  const invalidAudit = auditMedicalA11yPwaRule({
    medicalSummary: { ...medSummary, safeToSpendImpactCents: 100 as 0 },
    profileMode: 'couple_standard',
    a11yPrefs: { ...DEFAULT_A11Y_PREFERENCES },
    osPrefersReducedMotion: false,
    queueEntries: compacted.entries,
  });
  check(
    validAudit.passed && !invalidAudit.passed && invalidAudit.issues.length >= 2,
    '7. Regra V3-09 aprova estado íntegro e detecta violação sintética de isolamento/Livre Hoje',
  );

  // 8. Protocolo Refino V3 na cópia exposta
  const exposedCopy = [
    ...Object.values(MEDICAL_A11Y_PWA_COPY),
    medSummary.headline,
    medSummary.detail,
    swWaiting.badgeLabel,
    swWaiting.title,
    swWaiting.detail,
    swOffline.badgeLabel,
    swOffline.title,
    swOffline.detail,
    queueViewOnlineEmpty.title,
    queueViewOnlineEmpty.detail,
    queueViewWaiting.title,
    queueViewWaiting.detail,
  ]
    .join('\n')
    .toLowerCase();
  const leaked = FORBIDDEN_REFINO_TERMS.find((t) => exposedCopy.includes(t));
  check(
    !leaked,
    leaked
      ? `8. Termo proibido detectado: ${leaked}`
      : '8. Protocolo Refino V3 respeitado em toda cópia visível de V3-15',
  );

  return { passed, results };
}
