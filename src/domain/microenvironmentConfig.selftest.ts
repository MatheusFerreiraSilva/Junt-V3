import { createSeedSnapshot } from '../data/seedHouseholdData';
import type { SuperTabId } from '../types/finance';
import { selectFullAppSnapshot } from './domainSelectors';
import {
  buildMicroenvironmentsMap,
  getSubModuleVisualToken,
  mapLegacyDestinationToModule,
  resolveDefaultSubModule,
  type LegacyNavDestination,
} from './microenvironmentConfig';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Falha na asserção (Etapa V2-04): ${message}`);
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

  // 1. 4 Super-Abas e 15 sub-módulos únicos sem duplicação de ID
  const superTabs: SuperTabId[] = ['cockpit', 'operations', 'wealth', 'strategy'];
  const allSubModuleIds = new Set<string>();
  let totalSubModules = 0;

  for (const tab of superTabs) {
    const def = medMap[tab];
    assert(Boolean(def) && def.subModules.length > 0, `Super-Aba ${tab} deve possuir sub-módulos.`);
    for (const sub of def.subModules) {
      assert(!allSubModuleIds.has(sub.id), `Sub-módulo duplicado detectado: ${sub.id}`);
      allSubModuleIds.add(sub.id);
      const token = getSubModuleVisualToken(sub.accentColor);
      assert(Boolean(token.glowHex), `Token visual obrigatório para ${sub.accentColor}.`);
      totalSubModules += 1;
    }
  }
  assert(
    totalSubModules === 15,
    `Esperados exatamente 15 sub-módulos na V2, obtidos ${totalSubModules}.`,
  );
  results.push('Estrutura 4 Super-Abas × 15 Sub-módulos sem IDs duplicados validada');

  // 2. Adaptação por ProfileMode (`medical_shift` vs `couple_standard`)
  const medShiftsSub = medMap.operations.subModules.find((s) => s.id === 'shifts');
  assert(
    Boolean(medShiftsSub) &&
      medShiftsSub!.hidden === false &&
      resolveDefaultSubModule('operations', 'medical_shift') === 'shifts',
    'Perfil medical_shift deve exibir shifts e defini-lo como sub-módulo padrão de Operações.',
  );

  const stdState = createSeedSnapshot('couple_standard', '2026-12-14');
  const stdSnapshot = selectFullAppSnapshot(stdState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'couple',
  });
  const stdMap = buildMicroenvironmentsMap(stdSnapshot, stdState);
  const stdShiftsSub = stdMap.operations.subModules.find((s) => s.id === 'shifts');
  assert(
    Boolean(stdShiftsSub) &&
      stdShiftsSub!.hidden === true &&
      resolveDefaultSubModule('operations', 'couple_standard') === 'credit',
    'Perfil couple_standard deve ocultar shifts e definir credit como padrão de Operações.',
  );
  results.push('Adaptação por ProfileMode (medical_shift vs couple_standard) validada');

  // 3. Patrimônio em 3 Blocos dedicados + KPIs formatados em BRL / meses
  const wealthIds = medMap.wealth.subModules.map((s) => s.id);
  assert(
    wealthIds.includes('all_pots') &&
      wealthIds.includes('shield_p1') &&
      wealthIds.includes('dreams_p2') &&
      wealthIds.includes('freedom_p3'),
    'Super-Aba Patrimônio deve conter all_pots e os 3 blocos shield_p1, dreams_p2 e freedom_p3.',
  );
  const allPotsBadge = medMap.wealth.subModules.find((s) => s.id === 'all_pots')?.badgeText ?? '';
  const shieldBadge = medMap.wealth.subModules.find((s) => s.id === 'shield_p1')?.badgeText ?? '';
  assert(
    allPotsBadge.includes('R$') && shieldBadge.includes('meses') && shieldBadge.includes(','),
    `KPIs do Patrimônio devem formatar BRL e meses com vírgula (obtido: ${allPotsBadge} | ${shieldBadge}).`,
  );
  results.push('Patrimônio em 3 Blocos dedicados e KPIs vivos formatados validados');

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
      mapLegacyDestinationToModule('wealth_medical', 'couple_standard').subModule === 'all_pots',
    'Conversão de wealth_medical deve desacoplar medical_shift para operations/shifts e couple_standard para wealth/all_pots.',
  );
  results.push('Mapeamento retrocompatível de todas as rotas V1 validado');

  // 5. Modo solo adapta rótulo de estratégia
  const soloState = createSeedSnapshot('individual_solo', '2026-12-14');
  const soloSnapshot = selectFullAppSnapshot(soloState, {
    targetMonth: '2026-12',
    referenceDate: '2026-12-14',
    viewScope: 'partnerA',
  });
  const soloMap = buildMicroenvironmentsMap(soloSnapshot, soloState);
  const soloCoupleSub = soloMap.strategy.subModules.find((s) => s.id === 'couple_sync');
  assert(
    soloCoupleSub?.label === 'Meu Perfil' && soloCoupleSub?.badgeText === 'Solo',
    'Modo individual_solo deve adaptar rótulo e badge de couple_sync para Meu Perfil / Solo.',
  );
  results.push('Adaptação do sub-módulo strategy/couple_sync para individual_solo validada');

  return {
    passed: true,
    results,
  };
}
