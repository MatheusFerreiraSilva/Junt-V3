import React from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import type {
  Cents,
  ProfileMode,
  ShieldStatusResult,
} from '../../types/finance';
import { formatBRL } from '../../utils/currency';
import { BentoCard } from '../shared/BentoCard';
import { WindfallRouterCard } from './WindfallRouterCard';

export interface WindfallRouterViewProps {
  shieldStatus: ShieldStatusResult;
  profileMode: ProfileMode;
  suggestedWindfallCents: Cents;
  onExecuteWindfallSplit: (
    totalWindfallCents: Cents,
    weights: [number, number, number],
  ) => void;
  onOpenPrefilledPot1Deposit: (amountCents: Cents) => void;
  onGoToFirePortfolio?: () => void;
}

export const WindfallRouterView: React.FC<WindfallRouterViewProps> = ({
  shieldStatus,
  profileMode,
  suggestedWindfallCents,
  onExecuteWindfallSplit,
  onOpenPrefilledPot1Deposit,
  onGoToFirePortfolio,
}) => {
  const recommendedBaseCents =
    suggestedWindfallCents > 0 ? suggestedWindfallCents : 200_000;

  return (
    <div data-testid="wealth-windfall-view" className="space-y-4">
      <WindfallRouterCard
        shieldStatus={shieldStatus}
        profileMode={profileMode}
        onExecuteWindfallSplit={onExecuteWindfallSplit}
        onGoToFirePortfolio={onGoToFirePortfolio}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <BentoCard
          title="Regra de Roteamento & Soma Exata"
          subtitle="Nenhum centavo se perde na divisão proporcional entre os 3 Potes"
        >
          <div className="space-y-3 text-xs sm:text-sm text-[var(--text-secondary)]">
            <div className="bento-subcard p-3.5 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[var(--text-emerald)] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--text-primary)]">
                  Conservação em centavos inteiros
                </p>
                <p className="text-xs">
                  A divisão usa alocação pelo maior resto de centavos: a soma
                  das 3 fatias sempre fecha exatamente com o valor total
                  informado.
                </p>
              </div>
            </div>

            <div className="bento-subcard p-3.5 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[var(--pop-cobalt)] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--text-primary)]">
                  {shieldStatus.isShieldFloorBreached
                    ? 'Modo Prioridade Escudo ativo (< 3 meses)'
                    : 'Escudo protegido (> 3 meses)'}
                </p>
                <p className="text-xs">
                  {shieldStatus.isShieldFloorBreached
                    ? 'Quando o Pote 1 está abaixo de 3 meses, recomendamos a trilha 70% Escudo / 20% Sonhos / 10% Lazer para blindar sua casa mais rápido.'
                    : 'Com a reserva mínima de emergência pronta, você pode alternar livremente entre 50/30/20 ou 30/30/40 para acelerar sonhos e liberdade.'}
                </p>
              </div>
            </div>
          </div>
        </BentoCard>

        <BentoCard
          title="Ação em 1 Toque no Escudo"
          subtitle="Prefere enviar uma entrada pontual direto para o Pote 1 Escudo?"
        >
          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {suggestedWindfallCents > 0
                ? `Identificamos uma folga ou saldo disponível sugerido de ${formatBRL(suggestedWindfallCents)}. Você pode executar esse aporte agora mesmo com conta vinculada.`
                : 'Abra o modal já preenchido para enviar um aporte direto ao Pote 1 mantendo o rastreio da conta bancária de origem.'}
            </p>
            <button
              type="button"
              onClick={() => onOpenPrefilledPot1Deposit(recommendedBaseCents)}
              data-testid="windfall-prefilled-pot1-btn"
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                Executar aporte de {formatBRL(recommendedBaseCents)} no Pote 1
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </BentoCard>
      </div>
    </div>
  );
};
