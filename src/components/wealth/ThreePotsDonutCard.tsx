import React, { useMemo } from 'react';
import { buildThreePotsDonutModel } from '../../domain/wealthAndFireChartsHelpers';
import type { ShieldStatusResult } from '../../types/finance';
import { SvgThinDonutChart } from '../charts/SvgThinDonutChart';
import { BentoCard } from '../shared/BentoCard';

export interface ThreePotsDonutCardProps {
  shieldStatus: ShieldStatusResult;
}

export const ThreePotsDonutCard: React.FC<ThreePotsDonutCardProps> = ({
  shieldStatus,
}) => {
  const model = useMemo(() => buildThreePotsDonutModel(shieldStatus), [shieldStatus]);

  return (
    <BentoCard
      title="Divisão dos 3 Potes"
      subtitle="Visão rápida entre proteção da casa, sonhos próximos e longo prazo"
      data-testid="wealth-three-pots-donut-card"
    >
      <SvgThinDonutChart
        ariaLabel="Gráfico de rosca mostrando a distribuição entre Escudo da Casa, Sonhos e Liberdade"
        model={model}
        testId="wealth-three-pots-donut-chart"
        showTargetDriftBars={false}
      />
    </BentoCard>
  );
};
