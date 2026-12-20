import {
  BPS_TOTAL,
  FIRE_SCHEMA_VERSION,
  type Bps,
  type FireAssetPillar,
  type FireHorizonSettings,
  type FirePillarColorToken,
  type FirePortfolioState,
  type FireTaxRegime,
} from '../types/fire';

/**
 * Regras tributárias vigentes no Brasil revisadas em dezembro/2026
 * (MP 1.303/2025 caducou em outubro/2025 sem conversão em lei).
 * Estrutura extensível via `taxRegime` para futuras atualizações legislativas.
 */
export const FIRE_TAX_REGIMES_2026: Readonly<{
  etf_rv_br_2026: FireTaxRegime;
  etf_rf_br_2026: FireTaxRegime;
}> = {
  etf_rv_br_2026: {
    id: 'etf_rv_br_2026',
    label: 'ETF Renda Variável (B3)',
    shortBadge: 'DARF 6015',
    collectionMode: 'darf_6015',
    gainTaxBps: 1500,
    dayTradeTaxBps: 2000,
    has20kMonthlyExemption: false,
    hasComeCotas: false,
    hasIof: false,
    irpfGroupCode: '07',
    irpfItemCode: '09',
    darfCode: '6015',
    darfMinimumCents: 1000,
    taxNotesLastReviewedYear: 2026,
  },
  etf_rf_br_2026: {
    id: 'etf_rf_br_2026',
    label: 'ETF Renda Fixa (B3)',
    shortBadge: 'Retido na fonte',
    collectionMode: 'withheld_irrf',
    gainTaxBps: 1500,
    has20kMonthlyExemption: false,
    hasComeCotas: false,
    hasIof: false,
    irpfGroupCode: '07',
    irpfItemCode: '08',
    taxNotesLastReviewedYear: 2026,
  },
};

export interface FirePillarColorMeta {
  token: FirePillarColorToken;
  hex: string;
  barClass: string;
  softBgClass: string;
  borderClass: string;
  textClass: string;
}

/**
 * Paleta WCAG AA calibrada para Warm Paper (claro) e Obsidian Studio (escuro).
 */
export const FIRE_PILLAR_COLOR_META: Readonly<
  Record<FirePillarColorToken, FirePillarColorMeta>
> = {
  cobalt: {
    token: 'cobalt',
    hex: '#4B6BFB',
    barClass: 'bg-[#4B6BFB]',
    softBgClass: 'bg-[#4B6BFB]/12',
    borderClass: 'border-[#4B6BFB]/35',
    textClass: 'text-[#2D4AE0] dark:text-[#8CA2FF]',
  },
  emerald: {
    token: 'emerald',
    hex: '#10B981',
    barClass: 'bg-[#10B981]',
    softBgClass: 'bg-[#10B981]/12',
    borderClass: 'border-[#10B981]/35',
    textClass: 'text-[#047857] dark:text-[#34D399]',
  },
  amber: {
    token: 'amber',
    hex: '#D97706',
    barClass: 'bg-[#F59E0B]',
    softBgClass: 'bg-[#F59E0B]/15',
    borderClass: 'border-[#F59E0B]/40',
    textClass: 'text-[#92400E] dark:text-[#FCD34D]',
  },
  coral: {
    token: 'coral',
    hex: '#F15B4C',
    barClass: 'bg-[#F15B4C]',
    softBgClass: 'bg-[#F15B4C]/12',
    borderClass: 'border-[#F15B4C]/35',
    textClass: 'text-[#B91C1C] dark:text-[#FCA5A5]',
  },
};

export const DEFAULT_FIRE_SETTINGS: Readonly<FireHorizonSettings> = {
  monthlyTargetSpendCents: 0,
  extraBufferCents: 0,
  swrBps: 400,
  realReturnBps: 500,
  inflationBps: 450,
  rebalanceBandBps: 500,
};

/**
 * Template oficial dos 4 ETFs brasileiros (soma exata: 10.000 bps = 100%).
 * Todo pilar inicia estritamente com saldo e custo médio zerados (`R$ 0,00`).
 */
export const DEFAULT_FIRE_PILLARS_TEMPLATE: ReadonlyArray<
  Omit<FireAssetPillar, 'updatedAt'>
> = [
  {
    id: 'fire_pillar_wrld11',
    ticker: 'WRLD11',
    displayName: 'Ações Globais',
    roleLabel: 'Crescimento mundial em índice amplo',
    category: 'equity_global',
    colorToken: 'cobalt',
    targetWeightBps: 4500,
    adminFeeBps: 30,
    currentBalanceCents: 0,
    costBasisCents: 0,
    ownerScope: 'joint',
    taxRegime: FIRE_TAX_REGIMES_2026.etf_rv_br_2026,
    isActive: true,
  },
  {
    id: 'fire_pillar_imab11',
    ticker: 'IMAB11',
    displayName: 'Inflação Longa',
    roleLabel: 'Proteção de longo prazo acima do IPCA',
    category: 'fixed_income_inflation',
    colorToken: 'emerald',
    targetWeightBps: 2500,
    adminFeeBps: 25,
    currentBalanceCents: 0,
    costBasisCents: 0,
    ownerScope: 'joint',
    taxRegime: FIRE_TAX_REGIMES_2026.etf_rf_br_2026,
    isActive: true,
  },
  {
    id: 'fire_pillar_b5p211',
    ticker: 'B5P211',
    displayName: 'Inflação Curta',
    roleLabel: 'Amortecedor de juros e volatilidade',
    category: 'fixed_income_short_inflation',
    colorToken: 'amber',
    targetWeightBps: 1500,
    adminFeeBps: 20,
    currentBalanceCents: 0,
    costBasisCents: 0,
    ownerScope: 'joint',
    taxRegime: FIRE_TAX_REGIMES_2026.etf_rf_br_2026,
    isActive: true,
  },
  {
    id: 'fire_pillar_divo11',
    ticker: 'DIVO11',
    displayName: 'Dividendos Brasil',
    roleLabel: 'Empresas brasileiras pagadoras de proventos',
    category: 'equity_brazil_dividends',
    colorToken: 'coral',
    targetWeightBps: 1500,
    adminFeeBps: 50,
    currentBalanceCents: 0,
    costBasisCents: 0,
    ownerScope: 'joint',
    taxRegime: FIRE_TAX_REGIMES_2026.etf_rv_br_2026,
    isActive: true,
  },
];

function cloneTaxRegime(regime: FireTaxRegime): FireTaxRegime {
  return { ...regime };
}

/**
 * Cria um novo estado padrão do módulo Liberdade & Carteira com zero saldos inventados.
 */
export function createDefaultFirePortfolioState(
  nowIso: string = new Date().toISOString(),
): FirePortfolioState {
  return {
    schemaVersion: FIRE_SCHEMA_VERSION,
    isEnabled: false,
    settings: { ...DEFAULT_FIRE_SETTINGS },
    pillars: DEFAULT_FIRE_PILLARS_TEMPLATE.map((item) => ({
      ...item,
      taxRegime: cloneTaxRegime(item.taxRegime),
      updatedAt: nowIso,
    })),
    contributions: [],
    withdrawals: [],
    annualSnapshots: [],
    updatedAt: nowIso,
  };
}

/**
 * Soma os pesos-alvo em basis points considerando apenas os pilares ativos.
 */
export function sumPillarTargetWeightsBps(pillars: readonly FireAssetPillar[]): Bps {
  return pillars.reduce((acc, pillar) => {
    if (!pillar.isActive) return acc;
    return acc + (Number.isFinite(pillar.targetWeightBps) ? Math.trunc(pillar.targetWeightBps) : 0);
  }, 0);
}

/**
 * Valida se os pesos-alvo dos pilares ativos somam exatamente 10.000 bps (100,00%).
 */
export function isValidFireWeightSum(pillars: readonly FireAssetPillar[]): boolean {
  const active = pillars.filter((p) => p.isActive);
  if (active.length === 0) return false;
  return sumPillarTargetWeightsBps(active) === BPS_TOTAL;
}

/**
 * Formata basis points em percentual pt-BR limpo (ex.: 4500 -> "45%", 350 -> "3,5%", 25 -> "0,25%").
 */
export function formatBpsLabel(bps: Bps): string {
  const safe = Number.isFinite(bps) ? bps : 0;
  const pct = safe / 100;
  if (Number.isInteger(pct)) {
    return `${pct}%`;
  }
  const decimals = Math.abs(safe % 10) !== 0 ? 2 : 1;
  return `${pct.toFixed(decimals).replace('.', ',')}%`;
}
