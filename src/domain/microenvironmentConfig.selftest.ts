import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { SuperTabId } from '../types/finance';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  buildMicroenvironmentsMap,
  getSubModuleVisualToken,
  getSuperTabMeta,
  mapLegacyDestinationToModule,
  resolveDefaultSubModule,
  type LegacyNavDestination,
} from './microenvironmentConfig';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Falha na asserção (Etapa V2-04 / V2-16): ${message}`);
  }
}

export function runMicroenvironmentConfigSelfTests(): {
  passed: boolean;
  results: string[];
} {
  const results: string[] = [];

  const medState = createSeedSnapshot('medical_shift', '2026-12-14');
  const medSnapshot = selectFullAppSnapshot(medState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });
  const medMap = buildMicroenvironmentsMap(medSnapshot, medState);

  // 1. 4 Super-Abas intuitivas e 16 blocos únicos sem duplicação de ID
  assert(
    medMap.cockpit.label === 'Cockpit' &&
      medMap.operations.label === 'Fluxo' &&
      medMap.wealth.label === 'Patrimônio' &&
      medMap.strategy.label === 'Casal',
    'As 4 Super-Abas devem exibir rótulos literais Cockpit, Fluxo, Patrimônio e Casal.',
  );

  const superTabs: SuperTabId[] = ['cockpit', 'operations', 'wealth', 'strategy'];
  const allSubModuleIds = new Set<string>();
  let totalSubModules = 0;

  for (const tab of superTabs) {
    const def = medMap[tab];
    assert(Boolean(def) && def.subModules.length === 4, `Super-Aba ${tab} deve possuir 4 blocos.`);
    for (const sub of def.subModules) {
      assert(!allSubModuleIds.has(sub.id), `Sub-módulo duplicado detectado: ${sub.id}`);
      allSubModuleIds.add(sub.id);
      const token = getSubModuleVisualToken(sub.accentColor);
      assert(Boolean(token.glowHex), `Token visual obrigatório para ${sub.accentColor}.`);
      totalSubModules += 1;
    }
  }
  assert(
    totalSubModules === 16,
    `Esperados exatamente 16 blocos na V2, obtidos ${totalSubModules}.`,
  );
  results.push('Estrutura 4 Super-Abas (Cockpit, Fluxo, Patrimônio, Casal) × 16 Blocos sem IDs duplicados validada');

  // 2. Adaptação por ProfileMode (`medical_shift` vs `couple_standard`)
  const medShiftsSub = medMap.operations.subModules.find((s) => s.id === 'shifts');
  assert(
    Boolean(medShiftsSub) &&
      medShiftsSub!.requiresMedicalMode === true &&
      medShiftsSub!.hidden === false &&
      resolveDefaultSubModule('operations', 'medical_shift') === 'shifts' &&
      getSuperTabMeta('operations', 'medical_shift').sidebarSubtitle ===
        'Plantões, extrato, cartões e teto',
    'Perfil medical_shift deve exibir shifts e defini-lo como padrão de Fluxo.',
  );

  const stdState = createSeedSnapshot('couple_standard', '2026-12-14');
  const stdSnapshot = selectFullAppSnapshot(stdState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });
  const stdMap = buildMicroenvironmentsMap(stdSnapshot, stdState);
  const stdShiftsSub = stdMap.operations.subModules.find((s) => s.id === 'shifts');
  const stdVisibleOps = stdMap.operations.subModules.filter((s) => !s.hidden);
  assert(
    Boolean(stdShiftsSub) &&
      stdShiftsSub!.hidden === true &&
      stdVisibleOps.length === 3 &&
      resolveDefaultSubModule('operations', 'couple_standard') === 'ledger' &&
      getSuperTabMeta('operations', 'couple_standard').sidebarSubtitle ===
        'Extrato, cartões e teto',
    'Perfil couple_standard deve ocultar shifts (3 blocos ativos) e definir ledger como padrão de Fluxo.',
  );
  results.push('Adaptação por ProfileMode (medical_shift 16 blocos vs couple_standard 15 ativos) validada');

  // 3. Patrimônio desacoplado (Escudo, 3 Potes, Liberdade & Carteira) + KPIs vivos
  const wealthIds = medMap.wealth.subModules.map((s) => s.id);
  assert(
    wealthIds.includes('shield') &&
      wealthIds.includes('pots') &&
      wealthIds.includes('fire_freedom') &&
      wealthIds.includes('fire_portfolio'),
    'Super-Aba Patrimônio deve conter shield, pots, fire_freedom e fire_portfolio.',
  );
  const potsBadge = medMap.wealth.subModules.find((s) => s.id === 'pots')?.badgeText ?? '';
  const shieldBadge = medMap.wealth.subModules.find((s) => s.id === 'shield')?.badgeText ?? '';
  assert(
    potsBadge.includes('R$') && shieldBadge.includes('meses') && shieldBadge.includes(','),
    `KPIs do Patrimônio devem formatar BRL e meses com vírgula (obtido: ${potsBadge} | ${shieldBadge}).`,
  );
  results.push('Patrimônio em 4 blocos (Escudo, 3 Potes, Liberdade & Carteira) com KPIs vivos validado');

  // 4. Conversão retrocompatível de rotas legadas da V1
  const legacyRoutes: LegacyNavDestination[] = [
    'cockpit',
    'flow',
    'credit',
    'wealth_medical',
    'couple_hub',
  ];
  for (const route of legacyRoutes) {
    const mappedMed = mapLegacyDestinationToModule(route, 'medical_shift');
    const mappedStd = mapLegacyDestinationToModule(route, 'couple_standard');
    assert(
      allSubModuleIds.has(mappedMed.subModule) && allSubModuleIds.has(mappedStd.subModule),
      `Rota legada ${route} deve mapear para sub-módulo válido.`,
    );
  }
  assert(
    mapLegacyDestinationToModule('wealth_medical', 'medical_shift').superTab === 'operations' &&
      mapLegacyDestinationToModule('wealth_medical', 'medical_shift').subModule === 'shifts' &&
      mapLegacyDestinationToModule('wealth_medical', 'couple_standard').superTab === 'wealth' &&
      mapLegacyDestinationToModule('wealth_medical', 'couple_standard').subModule === 'pots',
    'Conversão de wealth_medical deve desacoplar medical_shift para operations/shifts e couple_standard para wealth/pots.',
  );
  results.push('Mapeamento retrocompatível de todas as rotas V1 validado');

  // 5. Modo solo adapta rótulo de Casal -> Meu Espaço
  const soloState = createSeedSnapshot('individual_solo', '2026-12-14');
  const soloSnapshot = selectFullAppSnapshot(soloState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'partnerA',
  });
  const soloMap = buildMicroenvironmentsMap(soloSnapshot, soloState);
  const soloCoupleSub = soloMap.strategy.subModules.find((s) => s.id === 'couple_sync');
  assert(
    soloCoupleSub?.label === 'Meu Espaço' && soloCoupleSub?.badgeText === 'Solo',
    'Modo individual_solo deve adaptar rótulo e badge de couple_sync para Meu Espaço / Solo.',
  );
  results.push('Adaptação do sub-módulo strategy/couple_sync para individual_solo validada');

  return {
    passed: true,
    results,
  };
}
