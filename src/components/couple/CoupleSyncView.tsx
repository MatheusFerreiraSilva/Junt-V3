import React from 'react';
import { ArrowRight, HeartHandshake, Settings2, ShieldCheck } from 'lucide-react';
import type {
  BankAccount,
  Household,
  ISODate,
  MonthKey,
  PartnerEqualizationResult,
  Transaction,
} from '../../types/finance';
import { BentoCard } from '../shared/BentoCard';
import { CopilotWhatsAppCard } from './CopilotWhatsAppCard';
import { PartnerEqualizationCard } from './PartnerEqualizationCard';

export interface CoupleSyncViewProps {
  household: Household;
  accounts: BankAccount[];
  equalization: PartnerEqualizationResult;
  copilotWhatsAppText: string;
  referenceDate: ISODate;
  targetMonth: MonthKey;
  showCoupleFeatures: boolean;
  onRegisterSettlement: (
    tx: Omit<Transaction, 'id' | 'householdId' | 'monthKey' | 'createdAt'>,
  ) => void;
  onOpenSettings: () => void;
}

export const CoupleSyncView: React.FC<CoupleSyncViewProps> = ({
  household,
  accounts,
  equalization,
  copilotWhatsAppText,
  referenceDate,
  targetMonth,
  showCoupleFeatures,
  onRegisterSettlement,
  onOpenSettings,
}) => {
  if (!showCoupleFeatures) {
    return (
      <div data-testid="couple-sync-solo-view" className="space-y-4">
        <BentoCard
          title="Modo Individual Ativo"
          subtitle="No perfil individual solo, não existe acerto bilateral entre parceiros"
          rightAction={
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Ajustar Casa &amp; Perfil</span>
            </button>
          }
        >
          <div className="space-y-3 text-xs sm:text-sm text-[var(--text-secondary)]">
            <div className="bento-subcard p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[var(--text-emerald)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-[var(--text-primary)]">
                  Foco 100% nas suas metas e decisões pessoais
                </p>
                <p>
                  Todas as despesas contam integralmente no seu ritmo e seus
                  combinados funcionam como metas pessoais. Se passar a dividir
                  contas com outra pessoa no futuro, basta alternar em Ajustes.
                </p>
              </div>
            </div>
          </div>
        </BentoCard>
      </div>
    );
  }

  return (
    <div data-testid="couple-sync-view" className="space-y-5">
      <PartnerEqualizationCard
        household={household}
        accounts={accounts}
        equalization={equalization}
        referenceDate={referenceDate}
        onRegisterSettlement={onRegisterSettlement}
      />

      <CopilotWhatsAppCard
        copilotWhatsAppText={copilotWhatsAppText}
        monthKey={targetMonth}
      />

      {/* Nota de Paz + Atalho para Ajustes -> Casa & Perfil */}
      <div className="bento-subcard p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <HeartHandshake className="w-5 h-5 text-[var(--pop-violet)] shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-xs">
            <p className="font-bold text-[var(--text-primary)]">
              Mesada individual não entra no acerto do casal
            </p>
            <p className="text-[var(--text-secondary)]">
              Apenas lançamentos de escopo conjunto compõem o rateio acima. Para
              alterar pesos de renda ou regra 50/50, use Casa &amp; Perfil.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          data-testid="couple-sync-open-settings-btn"
          className="min-h-[38px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>Editar Pesos em Ajustes</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
