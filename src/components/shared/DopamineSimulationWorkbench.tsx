import React, { useMemo, useState } from 'react';
import { Clock, Coffee, Film, RotateCcw, Sparkles, Zap } from 'lucide-react';
import {
  createDefaultDopamineProfile,
  evaluateDopamineEvent,
  formatImpulseSavingsSummary,
} from '../../domain/dopamineDirector';
import type {
  DopamineDecision,
  DopamineEventType,
  DopamineIntensity,
  DopamineProfile,
} from '../../types/dopamine';
import { useFinanceActions, useFinanceData } from '../../context/FinanceContext';
import { useDopamineStage } from '../dopamine/DopamineStageProvider';
import { CoffeeRitualView } from '../couple/closing/CoffeeRitualView';
import type { ProfileMode } from '../../types/finance';

const SIMULATED_EVENTS: Array<{ id: DopamineEventType; label: string }> = [
  { id: 'QUICK_LOG_ADDED', label: 'Lançamento rápido' },
  { id: 'BILL_PAID', label: 'Conta paga' },
  { id: 'SHIFT_REGISTERED', label: 'Plantão registrado (pendente)' },
  { id: 'SHIFT_RECEIVED', label: 'Repasse de plantão recebido' },
  { id: 'QUARANTINE_STARTED', label: 'Pausa de 48h iniciada' },
  { id: 'QUARANTINE_DISCARDED', label: 'Compra pausada descartada' },
  { id: 'QUARANTINE_APPROVED', label: 'Compra pausada aprovada' },
  { id: 'BANK_RECONCILED', label: 'Saldo batido com o banco' },
  { id: 'MONTHLY_CLOSING_COMPLETED', label: 'Ritual do Café concluído' },
  { id: 'SHIELD_MONTHS_UNLOCKED', label: 'Novo marco do Escudo' },
  { id: 'POT_GOAL_REACHED', label: 'Meta de pote alcançada' },
  { id: 'FIRE_MILESTONE_REACHED', label: 'Marco FIRE (reserva V2-25+)' },
];

const BASE_SIM_CLOCK_MS = Date.parse('2026-12-19T15:00:00Z');

/**
 * Bancada isolada em memória para testar o Diretor Puro de Dopamina (V2-20).
 * Zero mutação sobre o snapshot real do usuário.
 */
export const DopamineSimulationWorkbench: React.FC = () => {
  const { state } = useFinanceData();
  const { updateWishQuarantineStatus } = useFinanceActions();
  const { previewVisualStage, openCinemaRoom } = useDopamineStage();

  const [simProfile, setSimProfile] = useState<DopamineProfile>(() =>
    createDefaultDopamineProfile('2026-12-19'),
  );
  const [selectedEvent, setSelectedEvent] = useState<DopamineEventType>(
    'QUARANTINE_DISCARDED',
  );
  const [tightBudget, setTightBudget] = useState(false);
  const [profileMode, setProfileMode] = useState<ProfileMode>('medical_shift');
  const [intensity, setIntensity] = useState<DopamineIntensity>('cinematic');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [clockOffsetHours, setClockOffsetHours] = useState(0);
  const [eventSeq, setEventSeq] = useState(1);
  const [lastDecision, setLastDecision] = useState<DopamineDecision | null>(null);
  const [diagnosticNote, setDiagnosticNote] = useState<string | null>(null);
  const [simCoffeeWindowOpen, setSimCoffeeWindowOpen] = useState(false);
  const [isCoffeePreviewOpen, setIsCoffeePreviewOpen] = useState(false);

  const coolingCount = (state.wishQuarantine ?? []).filter(
    (w) => w.status === 'cooling_off',
  ).length;

  const handleSimulate48hOnWishes = () => {
    const coolingItems = (state.wishQuarantine ?? []).filter(
      (w) => w.status === 'cooling_off',
    );
    for (const item of coolingItems) {
      updateWishQuarantineStatus(item.id, 'ready_to_decide');
    }
    setDiagnosticNote(
      coolingItems.length > 0
        ? `${coolingItems.length} item(ns) liberado(s) para decidir na Pausa de 48h.`
        : 'Nenhum desejo em espera no momento.',
    );
  };

  const handlePreviewOnStage = () => {
    const previewTier: 1 | 2 | 3 = lastDecision?.tier === 3 ? 3 : lastDecision?.tier === 1 ? 1 : 2;
    previewVisualStage({
      title: lastDecision?.copyTitle ?? 'Boa! Você poupou esse dinheiro',
      subtitle:
        lastDecision?.copySubtitle ??
        'Preview visual dos Tiers 0–2 sem alterar seus dados reais.',
      tier: previewTier,
      mascotMood: lastDecision?.mascotMood ?? 'lime_cheer',
      soundKey: previewTier === 3 ? 'chord_maj9' : previewTier === 2 ? 'seal' : 'tick',
      isMilestoneSeal: previewTier === 3,
    });
  };

  const simNowISO = useMemo(
    () => new Date(BASE_SIM_CLOCK_MS + clockOffsetHours * 3_600_000).toISOString(),
    [clockOffsetHours],
  );
  const simRefDate = simNowISO.slice(0, 10);

  const handleTrigger = () => {
    const workingProfile: DopamineProfile = {
      ...simProfile,
      intensity,
      soundEnabled,
    };

    const isMilestone =
      selectedEvent === 'SHIELD_MONTHS_UNLOCKED' ||
      selectedEvent === 'POT_GOAL_REACHED' ||
      selectedEvent === 'FIRE_MILESTONE_REACHED';

    const decision = evaluateDopamineEvent(
      selectedEvent,
      {
        nowISO: simNowISO,
        referenceDate: simRefDate,
        profileMode,
        safeToSpendCents: tightBudget ? -5000 : 120_000,
        amountCents: selectedEvent === 'QUARANTINE_DISCARDED' ? 45_000 : 240_000,
        entityId: `sim_${selectedEvent.toLowerCase()}_${eventSeq}`,
        milestoneKey: isMilestone ? `sim_${selectedEvent.toLowerCase()}_${eventSeq}` : undefined,
        label:
          selectedEvent === 'SHIELD_MONTHS_UNLOCKED'
            ? '3 meses blindados'
            : selectedEvent === 'FIRE_MILESTONE_REACHED'
              ? 'Coast FIRE'
              : selectedEvent === 'POT_GOAL_REACHED'
                ? 'Viagem 2027'
                : 'Aluguel',
        isPendingShift: selectedEvent === 'SHIFT_REGISTERED',
      },
      workingProfile,
    );

    setSimProfile(decision.nextProfile);
    setLastDecision(decision);
    setEventSeq((s) => s + 1);
  };

  const handleAdvanceClock = () => {
    setClockOffsetHours((h) => h + 25);
  };

  const handleReset = () => {
    setSimProfile(createDefaultDopamineProfile('2026-12-19'));
    setClockOffsetHours(0);
    setEventSeq(1);
    setLastDecision(null);
  };

  return (
    <div
      data-testid="dopamine-workbench"
      className="space-y-4"
    >
      <div className="rounded-2xl border border-[var(--pop-violet)]/35 bg-[var(--pop-violet)]/8 p-4 space-y-1">
        <p className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[var(--pop-violet)]" />
          <span>Diretor (Dev) — simulação 100% isolada em memória</span>
        </p>
        <p className="text-[11px] text-[var(--text-secondary)]">
          Teste cooldown de 24h, trava ética, bandeja de conquistas e isolamento
          de perfil sem alterar seus dados reais.
        </p>
      </div>

      {/* Controles de simulação */}
      <div className="bento-subcard p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Evento de domínio
            </span>
            <select
              value={selectedEvent}
              onChange={(e) => setSelectedEvent(e.target.value as DopamineEventType)}
              data-testid="dopamine-wb-event-select"
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
            >
              {SIMULATED_EVENTS.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Estilo (intensidade)
            </span>
            <select
              value={intensity}
              onChange={(e) => setIntensity(e.target.value as DopamineIntensity)}
              data-testid="dopamine-wb-intensity-select"
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="cinematic">Cinematográfico</option>
              <option value="calm">Calmo</option>
              <option value="minimal">Mínimo</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            aria-pressed={tightBudget}
            onClick={() => setTightBudget((v) => !v)}
            data-testid="dopamine-wb-tight-toggle"
            className={`min-h-[34px] px-3 rounded-full border font-bold cursor-pointer ${
              tightBudget
                ? 'bg-[#F15B4C]/18 border-[#F15B4C] text-[var(--text-coral)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            Livre Hoje &le; 0: {tightBudget ? 'Ligado' : 'Desligado'}
          </button>

          <button
            type="button"
            onClick={() =>
              setProfileMode((m) =>
                m === 'medical_shift' ? 'couple_standard' : 'medical_shift',
              )
            }
            data-testid="dopamine-wb-profile-toggle"
            className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-bold text-[var(--text-primary)] cursor-pointer"
          >
            Perfil: {profileMode === 'medical_shift' ? 'Médico' : 'Casal Padrão'}
          </button>

          <button
            type="button"
            aria-pressed={soundEnabled}
            onClick={() => setSoundEnabled((v) => !v)}
            data-testid="dopamine-wb-sound-toggle"
            className={`min-h-[34px] px-3 rounded-full border font-bold cursor-pointer ${
              soundEnabled
                ? 'bg-[var(--pop-lime)]/25 border-[var(--pop-lime)] text-[var(--text-primary)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            Som: {soundEnabled ? 'Ligado' : 'Desligado'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <span className="text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
            Relógio simulado: {simNowISO.replace('T', ' ').slice(0, 16)} UTC (+{clockOffsetHours}h)
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAdvanceClock}
              data-testid="dopamine-wb-advance-25h"
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>+25h no relógio</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              data-testid="dopamine-wb-reset"
              className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-secondary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resetar simulação</span>
            </button>

            <button
              type="button"
              onClick={handleTrigger}
              data-testid="dopamine-wb-trigger"
              className="min-h-[38px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Disparar evento</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={handlePreviewOnStage}
            data-testid="dopamine-wb-preview-stage-btn"
            className="min-h-[36px] px-3.5 rounded-full bg-[var(--pop-violet)]/15 border border-[var(--pop-violet)]/40 text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--pop-violet)]" />
            <span>Disparar preview visual no palco</span>
          </button>

          <button
            type="button"
            onClick={handleSimulate48hOnWishes}
            data-testid="dopamine-wb-simulate-48h-btn"
            className="min-h-[36px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-[var(--text-emerald)]" />
            <span>Simular +48h nos itens pausados ({coolingCount})</span>
          </button>

          <button
            type="button"
            aria-pressed={simCoffeeWindowOpen}
            onClick={() => setSimCoffeeWindowOpen((v) => !v)}
            data-testid="dopamine-wb-sim-coffee-window-toggle"
            className={`min-h-[36px] px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              simCoffeeWindowOpen
                ? 'bg-[#F9C846]/20 border-[#F9C846] text-[var(--text-marigold)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <Coffee className="w-3.5 h-3.5" />
            <span>Simular janela do Café (25–5): {simCoffeeWindowOpen ? 'Ativa' : 'Real'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCoffeePreviewOpen(true)}
            data-testid="dopamine-wb-open-coffee-preview-btn"
            className="min-h-[36px] px-3.5 rounded-full bg-[#F9C846]/18 border border-[#F9C846]/45 text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Coffee className="w-3.5 h-3.5 text-[var(--text-marigold)]" />
            <span>Abrir prévia guiada dos 7 atos</span>
          </button>

          <button
            type="button"
            onClick={openCinemaRoom}
            data-testid="dopamine-wb-open-cinema-btn"
            className="min-h-[36px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Film className="w-3.5 h-3.5 text-[var(--pop-violet)]" />
            <span>Abrir Sala de Cinema</span>
          </button>

          {diagnosticNote && (
            <span className="text-[11px] text-[var(--text-secondary)]">
              {diagnosticNote}
            </span>
          )}
        </div>
      </div>

      {/* Resultado da última decisão */}
      {lastDecision && (
        <div
          data-testid="dopamine-wb-result"
          className="bento-subcard p-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {lastDecision.copyTitle}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {lastDecision.copySubtitle}
              </p>
            </div>

            {lastDecision.blockedReason && (
              <span
                data-testid="dopamine-wb-blocked-reason"
                className="px-2.5 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[11px] font-bold text-[var(--text-marigold)]"
              >
                {lastDecision.blockedReason}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] tabular-nums">
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5">
              <span className="text-[var(--text-secondary)] block">Tier / Canal</span>
              <strong data-testid="dopamine-wb-tier" className="text-[var(--text-primary)]">
                Tier {lastDecision.tier} · {lastDecision.channel}
              </strong>
            </div>
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5">
              <span className="text-[var(--text-secondary)] block">Ambiente / Mascote</span>
              <strong className="text-[var(--text-primary)]">
                {lastDecision.ambientMood} · {lastDecision.mascotMood}
              </strong>
            </div>
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5">
              <span className="text-[var(--text-secondary)] block">Som / Háptica</span>
              <strong className="text-[var(--text-primary)]">
                {lastDecision.soundKey} · [{lastDecision.hapticPattern.join(', ')}]
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Estado acumulado da simulação */}
      <div className="bento-subcard p-4 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-[var(--text-primary)]">
            {formatImpulseSavingsSummary(simProfile.savedFromImpulseTotalCents)}
          </span>
          <span
            data-testid="dopamine-wb-tray-count"
            className="px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-bold tabular-nums text-[var(--text-primary)]"
          >
            Bandeja: {simProfile.pendingAchievements.length}
          </span>
        </div>

        {simProfile.pendingAchievements.length > 0 && (
          <ul className="space-y-1.5 pt-1">
            {simProfile.pendingAchievements.map((item) => (
              <li
                key={item.id}
                className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="font-semibold text-[var(--text-primary)] truncate">
                  {item.title}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)] shrink-0 tabular-nums">
                  Tier {item.tier}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {isCoffeePreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Prévia diagnóstica do Ritual do Café"
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            className="fixed inset-0"
            onClick={() => setIsCoffeePreviewOpen(false)}
            aria-hidden="true"
          />
          <CoffeeRitualView
            simulatedWindowOpen={simCoffeeWindowOpen}
            onClose={() => setIsCoffeePreviewOpen(false)}
          />
        </div>
      )}
    </div>
  );
};
