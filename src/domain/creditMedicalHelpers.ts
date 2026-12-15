import type {
  CareerCostCategory,
  Household,
  ISODate,
  MedicalShift,
  MonthKey,
  ShiftType,
  TaxRegimeType,
  ViewScope,
} from '../types/finance';
import { resolveHouseholdPartners } from './unifiedLedger';

export const SHIFT_TYPE_META: Record<
  ShiftType,
  { label: string; defaultHours: number }
> = {
  day_12h: { label: '12h Diurno', defaultHours: 12 },
  night_12h: { label: '12h Noturno', defaultHours: 12 },
  full_24h: { label: '24h Integral', defaultHours: 24 },
  outpatient_procedure: { label: 'Ambulatório / Proc.', defaultHours: 6 },
};

export const CAREER_COST_CATEGORY_LABEL: Record<CareerCostCategory, string> = {
  crm_rqe: 'CRM / RQE',
  insurance: 'Seguro Resp. Civil',
  accounting: 'Contabilidade PJ',
  postgrad: 'Pós-graduação',
  equipment_transport: 'Equipamentos / Transp.',
};

export interface TaxRegimeOption {
  regime: TaxRegimeType;
  label: string;
  rateLabel: string;
  description: string;
  defaultRate: number;
}

export const TAX_REGIME_OPTIONS: TaxRegimeOption[] = [
  {
    regime: 'pf_carne_leao',
    label: 'Carnê-Leão PF',
    rateLabel: '27,5%',
    description: 'Tributação pessoa física sobre recebimentos mensais',
    defaultRate: 0.275,
  },
  {
    regime: 'pj_simples_iii',
    label: 'PJ Simples Anexo III',
    rateLabel: '6,0%',
    description: 'Fator R >= 28% com pró-labore otimizado',
    defaultRate: 0.06,
  },
  {
    regime: 'pj_simples_v',
    label: 'PJ Simples Anexo V',
    rateLabel: '15,5%',
    description: 'Anexo V sem enquadramento no Fator R',
    defaultRate: 0.155,
  },
  {
    regime: 'pj_lucro_presumido',
    label: 'Lucro Presumido',
    rateLabel: '11,33%',
    description: 'PIS/COFINS/IRPJ/CSLL federais + ISS referencial',
    defaultRate: 0.1133,
  },
  {
    regime: 'custom',
    label: 'Alíquota Personalizada',
    rateLabel: 'Editável',
    description: 'Defina exatamente a alíquota acordada com seu contador',
    defaultRate: 0.1,
  },
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export function formatMonthKeyShort(monthKey: MonthKey): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const yearShort = parts[0].slice(-2);
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  const label = SHORT_MONTH_NAMES[monthIdx] ?? parts[1];
  return `${label}/${yearShort}`;
}

export function formatDateShortPtBr(isoDate: ISODate): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function filterMedicalShiftsForScopeAndMonth(
  shifts: MedicalShift[],
  targetMonth: MonthKey,
  scope: ViewScope,
  household: Household,
): MedicalShift[] {
  const { partnerA, partnerB } = resolveHouseholdPartners(household);

  return shifts
    .filter((shift) => {
      if (shift.monthKey !== targetMonth) return false;
      if (household.profileMode === 'individual_solo' || scope === 'couple') {
        return true;
      }
      if (scope === 'partnerA') {
        return partnerA ? shift.doctorUid === partnerA.uid : false;
      }
      return partnerB ? shift.doctorUid === partnerB.uid : false;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface GroupedMedicalShiftsByLifecycle {
  scheduled: MedicalShift[];
  completedPending: MedicalShift[];
  paidReconciled: MedicalShift[];
}

export function groupMedicalShiftsByLifecycle(
  shifts: MedicalShift[],
): GroupedMedicalShiftsByLifecycle {
  const scheduled: MedicalShift[] = [];
  const completedPending: MedicalShift[] = [];
  const paidReconciled: MedicalShift[] = [];

  for (const shift of shifts) {
    if (shift.status === 'scheduled') {
      scheduled.push(shift);
    } else if (shift.status === 'completed_pending') {
      completedPending.push(shift);
    } else {
      paidReconciled.push(shift);
    }
  }

  return {
    scheduled,
    completedPending,
    paidReconciled,
  };
}
