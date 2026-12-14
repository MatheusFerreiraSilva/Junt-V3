/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  CreditCard,
  LayoutGrid,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from './components/ui/AppShell';
import type { NavDestination } from './components/ui/FloatingPillDock';
import type { PartnerAvatarSpec } from './components/ui/PartnerMonogram';
import type { MonthKey, ProfileMode, ThemeMode, ViewScope } from './types/finance';

const CURRENT_MONTH_KEY: MonthKey = '2026-12';

function shiftMonthKey(monthKey: MonthKey, delta: number): MonthKey {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr ?? '2026', 10);
  const month = Number.parseInt(mStr ?? '12', 10);
  const date = new Date(year, month - 1 + delta, 1);
  const nextY = date.getFullYear();
  const nextM = String(date.getMonth() + 1).padStart(2, '0');
  return `${nextY}-${nextM}`;
}

const PROFILE_META: Record<
  ProfileMode,
  {
    householdName: string;
    greeting: string;
    subtitle: string;
    partnerA: PartnerAvatarSpec;
    partnerB?: PartnerAvatarSpec;
  }
> = {
  couple_standard: {
    householdName: 'Marina & Lucas',
    greeting: 'Bom dia, Marina e Lucas',
    subtitle: 'Modo Casal Padrão · Liquidez compartilhada e combinados ativos',
    partnerA: {
      name: 'Marina',
      monogram: 'MA',
      color: '#D2F865',
      shape: 'flower',
    },
    partnerB: {
      name: 'Lucas',
      monogram: 'LU',
      color: '#4B6BFB',
      shape: 'squircle',
    },
  },
  medical_shift: {
    householdName: 'Dra. Clara & Rafael',
    greeting: 'Bom dia, Clara e Rafael',
    subtitle: 'Modo Médico Plantonista · Plantões, cofre tributário e 3 Potes',
    partnerA: {
      name: 'Clara',
      monogram: 'CL',
      color: '#8B5CF6',
      shape: 'hexagon',
    },
    partnerB: {
      name: 'Rafael',
      monogram: 'RA',
      color: '#F9C846',
      shape: 'circle',
    },
  },
  college_mode: {
    householdName: 'República Juntô',
    greeting: 'Olá, Bia e Pedro',
    subtitle: 'Modo Faculdade · Ritmo semanal, república e controle de parcelas',
    partnerA: {
      name: 'Bia',
      monogram: 'BI',
      color: '#F472B6',
      shape: 'flower',
    },
    partnerB: {
      name: 'Pedro',
      monogram: 'PE',
      color: '#10B981',
      shape: 'squircle',
    },
  },
  individual_solo: {
    householdName: 'Espaço Solo',
    greeting: 'Olá, Mariana',
    subtitle: 'Modo Individual Solo · Filtros de casal ocultos automaticamente',
    partnerA: {
      name: 'Mariana',
      monogram: 'MA',
      color: '#D2F865',
      shape: 'squircle',
    },
  },
};

export default function App() {
  const [activeDestination, setActiveDestination] =
    useState<NavDestination>('cockpit');
  const [activeMonthKey, setActiveMonthKey] =
    useState<MonthKey>(CURRENT_MONTH_KEY);
  const [viewScope, setViewScope] = useState<ViewScope>('couple');
  const [profileMode, setProfileMode] =
    useState<ProfileMode>('couple_standard');
  const [themeMode, setThemeMode] = useState<ThemeMode>('obsidian_dark');

  const [isOmniOpen, setIsOmniOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);

  const profileInfo = PROFILE_META[profileMode];
  const isSolo = profileMode === 'individual_solo';
  const isMedical = profileMode === 'medical_shift';

  const handleChangeProfileMode = (nextMode: ProfileMode) => {
    setProfileMode(nextMode);
    if (nextMode === 'individual_solo') {
      setViewScope('couple');
    }
  };

  const destinationMeta = useMemo(() => {
    switch (activeDestination) {
      case 'cockpit':
        return {
          title: profileInfo.greeting,
          stage: 'Etapa 10',
          icon: LayoutGrid,
          accent: 'var(--pop-emerald)',
          summary:
            'Cockpit Executivo seguindo a Regra dos 3 Blocos na primeira dobra: Livre para Gastar com memória de cálculo, Cofre de Contas Fixas em pastas empilhadas e Ritmo de Gastos.',
          blocks: [
            'Bloco 1 · Livre para Gastar (SafeToSpend + Cota Diária Segura)',
            'Bloco 2 · Cofre de Contas Fixas (Ação inline Reservar / Dar Baixa)',
            'Bloco 3 · Orçamento por Categoria & Ritmo de Gastos (Remanejar em 1 clique)',
          ],
        };
      case 'flow':
        return {
          title: 'Fluxo, Calendário & Projeções',
          stage: 'Etapa 12',
          icon: ArrowLeftRight,
          accent: 'var(--pop-cobalt)',
          summary:
            'Livro-razão unificado com triagem de duplicidades, calendário diário com detecção de Alerta de Caixa Negativo e horizontes de 3, 6, 12 e 24 meses.',
          blocks: [
            'Aba 1 · Extrato & Triagem de Duplicidades (Importação CSV/OFX)',
            'Aba 2 · Calendário Diário com Vales de Caixa projetados',
            'Aba 3 · Projeção Macro 3–24 meses considerando parcelas reais',
          ],
        };
      case 'credit':
        return {
          title: 'Crédito & Inteligência de Parcelas',
          stage: 'Etapas 13 e 14',
          icon: CreditCard,
          accent: 'var(--pop-marigold)',
          summary:
            'Raio-X da Fatura em 3 camadas, Teto de Parcelas (25% da renda líquida), Radar de Fragmentação, Simulador VPL à vista vs. parcelado e antecipação de carnês.',
          blocks: [
            'Raio-X da Fatura · Herança de meses anteriores + Parcelas novas + À vista',
            'Teto de Parcelas · Índice de Comprometimento para os próximos 12 meses',
            'Simulador VPL · Comparador À Vista com desconto vs. Parcelado',
          ],
        };
      case 'wealth_medical':
        if (isMedical) {
          return {
            title: 'Plantões Médicos & Protocolo X',
            stage: 'Etapas 15 e 16',
            icon: Stethoscope,
            accent: 'var(--pop-violet)',
            summary:
              'Ciclo completo dos plantões (Agendado → A Receber → Conciliado), Cofre de Impostos automático, Placar de Hospitais (D+X e glosas), Break-Even e 3 Potes.',
            blocks: [
              'Agenda & Conciliação de Plantões · Separação Competência vs. Caixa',
              'Cofre de Impostos & Placar de Hospitais · Prazo real D+X e taxa de glosa',
              'Alternância rápida · Protocolo X (Escudo, Sonhos e Liberdade)',
            ],
          };
        }
        return {
          title: 'Patrimônio · Protocolo X (3 Potes)',
          stage: 'Etapa 16',
          icon: ShieldCheck,
          accent: 'var(--pop-cobalt)',
          summary:
            'Construção patrimonial em 3 pilares: Pote 1 Escudo Patrimonial (6–12 meses), Pote 2 Sonhos com prazos e Pote 3 Liberdade & Multiplicação.',
          blocks: [
            'Pote 1 · Escudo Patrimonial com Tanque Visual e proteção abaixo de 3 meses',
            'Pote 2 · Sonhos & Metas com alocação dedicada e prazos',
            'Pote 3 · Liberdade Financeira & Atualização de Rendimento (Mark-to-Market)',
          ],
        };
      case 'couple_hub':
      default:
        return {
          title: isSolo
            ? 'Meu Espaço & Ajustes'
            : 'Combinados do Casal & Ajustes',
          stage: 'Etapa 16',
          icon: Users,
          accent: 'var(--pop-pink)',
          summary: isSolo
            ? 'Configurações pessoais do Juntô, alternância de Perfil (Casal, Médico, Faculdade, Solo), Progressive Disclosure e Appearance Studio.'
            : 'Acerto mensal sem burocracia, Combinados Ativos com histórico transparente, Modo Copiloto com resumo para WhatsApp e ajustes do casal.',
          blocks: isSolo
            ? [
                'Modo Individual Solo · Rateio e divisões entre parceiros ocultos',
                'Progressive Disclosure · Alternar entre Essencial e Avançado',
                'Appearance Studio · Temas Obsidian Dark e Warm Paper Light',
              ]
            : [
                'Acerto do Mês · Cálculo exato (50/50, proporcional ou por categoria)',
                'Combinados Ativos · Regras editáveis com histórico de alterações',
                'Modo Copiloto · Copiar Resumo para WhatsApp em 1 clique',
              ],
        };
    }
  }, [activeDestination, isMedical, isSolo, profileInfo.greeting]);

  const ActiveIcon = destinationMeta.icon;
  const activeScopeLabel =
    viewScope === 'couple'
      ? 'Casal'
      : viewScope === 'partnerA'
        ? profileInfo.partnerA.name
        : profileInfo.partnerB?.name ?? 'Parceiro B';

  return (
    <AppShell
      householdName={profileInfo.householdName}
      profileMode={profileMode}
      themeMode={themeMode}
      activeDestination={activeDestination}
      activeMonthKey={activeMonthKey}
      currentMonthKey={CURRENT_MONTH_KEY}
      viewScope={viewScope}
      partnerA={profileInfo.partnerA}
      partnerB={profileInfo.partnerB}
      unreadNotificationsCount={2}
      onNavigate={setActiveDestination}
      onPrevMonth={() =>
        setActiveMonthKey((prev) => shiftMonthKey(prev, -1))
      }
      onNextMonth={() =>
        setActiveMonthKey((prev) => shiftMonthKey(prev, 1))
      }
      onChangeViewScope={setViewScope}
      onChangeTheme={setThemeMode}
      onChangeProfileMode={handleChangeProfileMode}
      onOpenOmniInput={() => setIsOmniOpen(true)}
      onOpenNotifications={() => setIsNotificationsOpen(true)}
      onOpenAssistant={() => setIsAssistantOpen(true)}
    >
      {/* Card Principal de Pré-Visualização Estrutural da Etapa 03 */}
      <section className="bento-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <span
                className="inline-flex w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: destinationMeta.accent }}
                aria-hidden="true"
              />
              <span>{destinationMeta.stage}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Competência {activeMonthKey}</span>
              {!isSolo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Visão: {activeScopeLabel}</span>
                </>
              )}
            </div>

            <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] [text-wrap:balance]">
              {destinationMeta.title}
            </h1>

            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              {destinationMeta.summary}
            </p>
          </div>

          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]"
            aria-hidden="true"
          >
            <ActiveIcon className="w-6 h-6 text-[var(--text-primary)]" />
          </div>
        </div>

        {/* Grade Estrutural dos Blocos Planejados */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {destinationMeta.blocks.map((blockText, idx) => (
            <div
              key={blockText}
              className="bento-subcard p-4 flex flex-col justify-between gap-3"
            >
              <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                0{idx + 1}. Módulo Planejado
              </span>
              <p className="text-sm font-medium text-[var(--text-primary)] leading-snug">
                {blockText}
              </p>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
          <span>{profileInfo.subtitle}</span>
          <button
            type="button"
            onClick={() => setIsOmniOpen(true)}
            className="min-h-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] font-semibold text-xs inline-flex items-center gap-2 hover:brightness-95 active:scale-95 transition-all whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Testar Gatilho Omni-Input</span>
          </button>
        </div>
      </section>

      {/* Drawer Placeholder: Omni-Input (+) */}
      {isOmniOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="omni-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-[var(--pop-pink)] text-[#141518] flex items-center justify-center shrink-0">
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </span>
                <div>
                  <h2
                    id="omni-modal-title"
                    className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                  >
                    Omni-Input Rápido
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Etapa 11 · Parser NLP, Rateio Misto & Simulador VPL
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOmniOpen(false)}
                aria-label="Fechar modal Omni-Input"
                className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bento-subcard p-4 space-y-2 text-sm text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">
                Exemplo de comando natural suportado na Etapa 11:
              </p>
              <p className="font-mono text-xs text-[var(--pop-cobalt)] dark:text-[var(--pop-lime)]">
                &quot;Mercado 240,50 credito nubank 2x 50/50&quot;
              </p>
              <p className="text-xs">
                Extrairá automaticamente valor em centavos, categoria, cartão,
                parcelamento único e divisão entre parceiros.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsOmniOpen(false)}
                className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] font-semibold text-sm cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer Placeholder: Notificações */}
      {isNotificationsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notifications-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Bell className="w-5 h-5 text-[var(--pop-coral)]" />
                <h2
                  id="notifications-modal-title"
                  className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                >
                  Central de Alertas
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsNotificationsOpen(false)}
                aria-label="Fechar notificações"
                className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              Os alertas reais de Alerta de Caixa Negativo, Teto de Parcelas e
              Triagem de Duplicidades serão conectados aos seletores na Etapa 08
              e ao fluxo completo nas Etapas 10–15.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsNotificationsOpen(false)}
                className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold text-sm border border-[var(--border-subtle)] cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer Placeholder: Copiloto IA */}
      {isAssistantOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assistant-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-[var(--pop-pink)]" />
                <h2
                  id="assistant-modal-title"
                  className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                >
                  Assistente Juntô
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsAssistantOpen(false)}
                aria-label="Fechar assistente"
                className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              Na Etapa 22, o assistente contextual responderá perguntas usando
              exclusivamente os seletores verificados em{' '}
              <span className="font-semibold text-[var(--text-primary)]">
                domainSelectors.ts
              </span>
              .
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsAssistantOpen(false)}
                className="min-h-[44px] px-5 rounded-full bg-[var(--pop-pink)] text-[#141518] font-semibold text-sm cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
