import React from 'react';
import { AMBIENT_MOOD_TOKENS } from '../../domain/dopamineMotionHelpers';
import type { AmbientMoodKey } from '../../types/dopamine';

export interface LivingMeshCanvasProps {
  ambientMood: AmbientMoodKey;
  resolvedTheme: 'obsidian_dark' | 'warm_paper_light';
  enabled: boolean;
  isReducedMotion: boolean;
  waveKey: number;
}

/**
 * Fundo cinematográfico Tier 0 (V2-21):
 * - Warm Paper: película clara quente com orbes difusos ultrassutis (0.05–0.09)
 * - Obsidian Studio: sala de cinema / darkroom com chiaroscuro suave (0.09–0.14)
 * - Zero animação de filter/width/height (100% transform GPU 60fps).
 */
export const LivingMeshCanvas: React.FC<LivingMeshCanvasProps> = ({
  ambientMood,
  resolvedTheme,
  enabled,
  isReducedMotion,
  waveKey,
}) => {
  const tokens = AMBIENT_MOOD_TOKENS[ambientMood];
  const orbs =
    resolvedTheme === 'obsidian_dark'
      ? tokens.obsidianOrbs
      : tokens.warmPaperOrbs;
  const shouldPause = !enabled || isReducedMotion || tokens.pausedInCalm;

  return (
    <div
      data-testid="living-mesh-canvas"
      data-mood={ambientMood}
      data-motion={shouldPause ? 'paused' : 'active'}
      aria-hidden="true"
      className={`junto-living-mesh ${shouldPause ? 'junto-living-mesh--paused' : ''}`}
      style={
        {
          ['--junto-mesh-duration' as string]: `${tokens.durationSec}s`,
        } as React.CSSProperties
      }
    >
      <div
        className="junto-mesh-orb junto-mesh-orb-a"
        style={{
          background: `radial-gradient(circle, ${orbs[0]} 0%, transparent 66%)`,
        }}
      />
      <div
        className="junto-mesh-orb junto-mesh-orb-b"
        style={{
          background: `radial-gradient(circle, ${orbs[1]} 0%, transparent 66%)`,
        }}
      />
      <div
        className="junto-mesh-orb junto-mesh-orb-c"
        style={{
          background: `radial-gradient(circle, ${orbs[2]} 0%, transparent 66%)`,
        }}
      />

      {waveKey > 0 && enabled && !isReducedMotion && (
        <div key={waveKey} className="junto-celebration-wave" />
      )}

      <div className="junto-film-grain" />
    </div>
  );
};
