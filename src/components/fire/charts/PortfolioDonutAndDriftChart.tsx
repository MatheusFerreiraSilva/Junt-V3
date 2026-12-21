import React, { useMemo } from 'react';
import { buildFirePortfolioDonutModel } from '../../../domain/wealthAndFireChartsHelpers';
import type { Bps, FireAssetOwnerScope, FireAssetPillar } from '../../../types/fire';
import { SvgThinDonutChart } from '../../charts/SvgThinDonutChart';
import { BentoCard } from '../../shared/BentoCard';

export interface PortfolioDonutAndDriftChartProps {
  pillars: readonly FireAssetPillar[];
  ownerFilter: FireAssetOwnerScope;
  toleranceBps: Bps;
}

export const PortfolioDonutAndDriftChart: React.FC<PortfolioDonutAndDriftChartProps> = ({
  pillars,
  ownerFilter,
  toleranceBps,
}) => {
  const model = useMemo(
    () => buildFirePortfolioDonutModel(pillars, ownerFilter, toleranceBps),
    [pillars, ownerFilter, toleranceBps],
  );

  return (
    <BentoCard
      title="Divisão Atual vs. Alvo"
      subtitle={
        model.hasAnyBalance
          ? `Toque ou navegue com as setas para comparar cada pilar com o plano de ${(model.toleranceBps / 100).toFixed(0)} p.p.`
          : 'Anel tracejado mostra o plano combinado antes do primeiro lançamento'
      }
      data-testid="fire-portfolio-donut-card"
    >
      <SvgThinDonutChart
        ariaLabel="Gráfico de rosca da carteira de longo prazo comparando peso atual e peso alvo"
        model={model.donut}
        testId="fire-portfolio-donut-chart"
        showTargetDriftBars
      />
    </BentoCard>
  );
};
