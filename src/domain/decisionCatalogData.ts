import type {
  DecisionCatalogCategoryGroup,
  DecisionCatalogItem,
  ISODate,
  MonthKey,
} from '../types/finance';
import { diffMonths } from './occurrenceProjection';

export const DECISION_GROUP_LABELS: Record<
  DecisionCatalogCategoryGroup,
  string
> = {
  immediate_consumption: 'Consumo Imediato (1x Obrigatório)',
  experiences_events: 'Experiências & Eventos (Até a Data)',
  short_duration_style: 'Curta Duração & Estilo',
  medium_duration_daily: 'Média Duração & Uso Diário',
  durable_wealth: 'Bens Duráveis & Patrimônio',
};

const MIN_RECOMMENDED_INSTALLMENTS_BY_ID: Record<string, number> = {
  cat_dinner: 1,
  cat_groceries: 1,
  cat_delivery: 1,
  cat_fuel_ride: 1,
  cat_travel: 1,
  cat_concert: 1,
  cat_course: 1,
  cat_clothing: 1,
  cat_perfume: 1,
  cat_books: 1,
  cat_gift: 1,
  cat_sneakers: 1,
  cat_wearable: 1,
  cat_glasses: 1,
  cat_small_appliance: 1,
  cat_smartphone: 1,
  cat_laptop: 1,
  cat_tv: 1,
  cat_fridge_washer: 1,
  cat_mattress_sofa: 1,
};

/**
 * Catálogo Rápido Pré-Calibrado do Protocolo DECISÃO:
 * 20 itens exatos distribuídos em 5 grupos de vida útil econômica.
 */
export const DECISION_QUICK_CATALOG: DecisionCatalogItem[] = [
  // 1. Consumo Imediato (4 itens — forceSinglePayment: true)
  {
    id: 'cat_dinner',
    label: 'Jantar / Restaurante',
    group: 'immediate_consumption',
    estimatedLifespanDays: 1,
    recommendedMaxInstallments: 1,
    forceSinglePayment: true,
    defaultCategoryId: 'cat_food',
    icon: 'utensils',
  },
  {
    id: 'cat_groceries',
    label: 'Mercado / Feira do Mês',
    group: 'immediate_consumption',
    estimatedLifespanDays: 15,
    recommendedMaxInstallments: 1,
    forceSinglePayment: true,
    defaultCategoryId: 'cat_food',
    icon: 'shopping-cart',
  },
  {
    id: 'cat_delivery',
    label: 'Delivery / Café',
    group: 'immediate_consumption',
    estimatedLifespanDays: 1,
    recommendedMaxInstallments: 1,
    forceSinglePayment: true,
    defaultCategoryId: 'cat_food',
    icon: 'coffee',
  },
  {
    id: 'cat_fuel_ride',
    label: 'Combustível / Uber',
    group: 'immediate_consumption',
    estimatedLifespanDays: 7,
    recommendedMaxInstallments: 1,
    forceSinglePayment: true,
    defaultCategoryId: 'cat_transporte',
    icon: 'car',
  },

  // 2. Experiências & Eventos (3 itens — requiresEventDate: true)
  {
    id: 'cat_travel',
    label: 'Viagem / Passagem Aérea',
    group: 'experiences_events',
    estimatedLifespanDays: 10,
    recommendedMaxInstallments: 12,
    requiresEventDate: true,
    defaultCategoryId: 'cat_lazer',
    icon: 'plane',
  },
  {
    id: 'cat_concert',
    label: 'Show / Festival / Ingresso',
    group: 'experiences_events',
    estimatedLifespanDays: 1,
    recommendedMaxInstallments: 6,
    requiresEventDate: true,
    defaultCategoryId: 'cat_lazer',
    icon: 'ticket',
  },
  {
    id: 'cat_course',
    label: 'Curso / Workshop / Congresso',
    group: 'experiences_events',
    estimatedLifespanDays: 180,
    recommendedMaxInstallments: 6,
    requiresEventDate: true,
    defaultCategoryId: 'cat_faculdade',
    icon: 'graduation-cap',
  },

  // 3. Curta Duração & Estilo (4 itens)
  {
    id: 'cat_clothing',
    label: 'Roupas / Moda',
    group: 'short_duration_style',
    estimatedLifespanDays: 180,
    recommendedMaxInstallments: 3,
    defaultCategoryId: 'cat_pessoal',
    icon: 'shirt',
  },
  {
    id: 'cat_perfume',
    label: 'Perfume / Cosméticos',
    group: 'short_duration_style',
    estimatedLifespanDays: 120,
    recommendedMaxInstallments: 2,
    defaultCategoryId: 'cat_pessoal',
    icon: 'sparkles',
  },
  {
    id: 'cat_books',
    label: 'Livros / Material',
    group: 'short_duration_style',
    estimatedLifespanDays: 180,
    recommendedMaxInstallments: 2,
    defaultCategoryId: 'cat_faculdade',
    icon: 'book-open',
  },
  {
    id: 'cat_gift',
    label: 'Presente / Data Especial',
    group: 'short_duration_style',
    estimatedLifespanDays: 30,
    recommendedMaxInstallments: 2,
    defaultCategoryId: 'cat_lazer',
    icon: 'gift',
  },

  // 4. Média Duração & Uso Diário (4 itens)
  {
    id: 'cat_sneakers',
    label: 'Tênis / Calçado',
    group: 'medium_duration_daily',
    estimatedLifespanDays: 365,
    recommendedMaxInstallments: 4,
    defaultCategoryId: 'cat_pessoal',
    icon: 'footprints',
  },
  {
    id: 'cat_wearable',
    label: 'Fone / Smartwatch',
    group: 'medium_duration_daily',
    estimatedLifespanDays: 730,
    recommendedMaxInstallments: 6,
    defaultCategoryId: 'cat_pessoal',
    icon: 'watch',
  },
  {
    id: 'cat_glasses',
    label: 'Óculos / Relógio',
    group: 'medium_duration_daily',
    estimatedLifespanDays: 730,
    recommendedMaxInstallments: 6,
    defaultCategoryId: 'cat_saude',
    icon: 'glasses',
  },
  {
    id: 'cat_small_appliance',
    label: 'Eletroportátil (Airfryer / Café)',
    group: 'medium_duration_daily',
    estimatedLifespanDays: 730,
    recommendedMaxInstallments: 6,
    defaultCategoryId: 'cat_moradia',
    icon: 'zap',
  },

  // 5. Bens Duráveis & Patrimônio (5 itens)
  {
    id: 'cat_smartphone',
    label: 'Celular / Smartphone',
    group: 'durable_wealth',
    estimatedLifespanDays: 1095,
    recommendedMaxInstallments: 10,
    defaultCategoryId: 'cat_pessoal',
    icon: 'smartphone',
  },
  {
    id: 'cat_laptop',
    label: 'Notebook / Tablet',
    group: 'durable_wealth',
    estimatedLifespanDays: 1460,
    recommendedMaxInstallments: 12,
    defaultCategoryId: 'cat_moradia',
    icon: 'laptop',
  },
  {
    id: 'cat_tv',
    label: 'TV / Vídeo / Som',
    group: 'durable_wealth',
    estimatedLifespanDays: 1825,
    recommendedMaxInstallments: 12,
    defaultCategoryId: 'cat_moradia',
    icon: 'tv',
  },
  {
    id: 'cat_fridge_washer',
    label: 'Geladeira / Lava e Seca',
    group: 'durable_wealth',
    estimatedLifespanDays: 3650,
    recommendedMaxInstallments: 12,
    defaultCategoryId: 'cat_moradia',
    icon: 'home',
  },
  {
    id: 'cat_mattress_sofa',
    label: 'Colchão / Sofá / Móvel',
    group: 'durable_wealth',
    estimatedLifespanDays: 2920,
    recommendedMaxInstallments: 12,
    defaultCategoryId: 'cat_moradia',
    icon: 'sofa',
  },
];

function normalizeSearch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function findDecisionCatalogItemById(
  id?: string,
): DecisionCatalogItem | undefined {
  if (!id) return undefined;
  return DECISION_QUICK_CATALOG.find((item) => item.id === id);
}

export function searchDecisionCatalog(query: string): DecisionCatalogItem[] {
  const norm = normalizeSearch(query);
  if (!norm) return DECISION_QUICK_CATALOG;

  return DECISION_QUICK_CATALOG.filter((item) => {
    const labelNorm = normalizeSearch(item.label);
    const groupNorm = normalizeSearch(DECISION_GROUP_LABELS[item.group]);
    return labelNorm.includes(norm) || groupNorm.includes(norm);
  });
}

/**
 * Calcula a faixa recomendada de parcelamento cruzando vida útil econômica do bem
 * e data do evento (para experiências/viagens que precisam estar quitadas antes da partida).
 */
export function computeRecommendedInstallmentBounds(
  item: DecisionCatalogItem,
  referenceDate: ISODate,
  eventDate?: ISODate,
): { min: number; max: number; reason: string } {
  const min = MIN_RECOMMENDED_INSTALLMENTS_BY_ID[item.id] ?? 1;

  if (item.forceSinglePayment) {
    return {
      min: 1,
      max: 1,
      reason:
        'Consumo imediato: evite pagar parcelas depois que o consumo já acabou.',
    };
  }

  if (item.requiresEventDate && eventDate) {
    const refMonth: MonthKey = referenceDate.slice(0, 7);
    const eventMonth: MonthKey = eventDate.slice(0, 7);
    const monthsUntilEvent = Math.max(1, diffMonths(refMonth, eventMonth));
    const maxAllowed = Math.min(
      item.recommendedMaxInstallments,
      monthsUntilEvent,
      12,
    );
    return {
      min: 1,
      max: Math.max(1, maxAllowed),
      reason: `Prazo máximo limitado a ${maxAllowed}x para estar 100% quitado antes do evento (${eventMonth}).`,
    };
  }

  return {
    min,
    max: Math.max(1, item.recommendedMaxInstallments),
    reason: `Vida útil estimada de ${item.estimatedLifespanDays} dias comporta até ${item.recommendedMaxInstallments}x sem descasamento patrimonial.`,
  };
}
