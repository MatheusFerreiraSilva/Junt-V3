import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  HeartHandshake,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  User,
  Wallet,
  X,
} from 'lucide-react';
import {
  useFinanceActions,
  useFinanceData,
  useFinanceUI,
} from '../../context/FinanceContext';
import { resolveHouseholdPartners } from '../../domain/unifiedLedger';
import type {
  ExperienceTier,
  ProfileMode,
  SplitRuleMode,
} from '../../types/finance';
import { JuntoMascot } from '../shared/JuntoMascot';

const PROFILE_CARDS: Array<{
  id: ProfileMode;
  title: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  accentClass: string;
}> = [
  {
    id: 'couple_standard',
    title: 'Casal Padrão',
    description:
      'Rateio 50/50 ou proporcional, combinados e metas em conjunto sem atritos.',
    icon: HeartHandshake,
    accentClass: 'text-[var(--pop-pink)]',
  },
  {
    id: 'medical_shift',
    title: 'Médico Plantonista',
    description:
      'Controle de plantões, cofre automático de impostos e placar de hospitais.',
    icon: Stethoscope,
    accentClass: 'text-[var(--pop-violet)]',
  },
  {
    id: 'college_mode',
    title: 'Modo Faculdade',
    description:
      'Mesada, bolsa, divisão de república e ritmo semanal simples.',
    icon: GraduationCap,
    accentClass: 'text-[var(--pop-marigold)]',
  },
  {
    id: 'individual_solo',
    title: 'Individual Solo',
    description:
      'Foco 100% pessoal, oculta divisões de casal mantendo Escudo e Crédito.',
    icon: User,
    accentClass: 'text-[var(--pop-cobalt)]',
  },
];

export const OnboardingWizardModal: React.FC = () => {
  const { state, scenarioKey } = useFinanceData();
  const { isOnboardingOpen, setOnboardingOpen } = useFinanceUI();
  const { completeOnboardingSetup } = useFinanceActions();

  const { partnerA, partnerB } = resolveHouseholdPartners(state.household);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [profileMode, setProfileMode] = useState<ProfileMode>(
    state.household.profileMode,
  );
  const [experienceTier, setExperienceTier] = useState<ExperienceTier>(
    state.household.experienceTier,
  );
  const [householdName, setHouseholdName] = useState(state.household.name);
  const [partnerAName, setPartnerAName] = useState(partnerA?.name ?? 'Você');
  const [partnerBName, setPartnerBName] = useState(
    partnerB?.name ?? 'Parceiro(a)',
  );
  const [splitRuleMode, setSplitRuleMode] = useState<SplitRuleMode>(
    state.household.settings.splitRuleMode,
  );
  const [seedChoice, setSeedChoice] = useState<'demo' | 'clean_slate'>(
    scenarioKey === 'clean_slate' ? 'clean_slate' : 'demo',
  );

  useEffect(() => {
    if (!isOnboardingOpen) return;
    setStep(1);
    setProfileMode(state.household.profileMode);
    setExperienceTier(state.household.experienceTier);
    setHouseholdName(state.household.name);
    setPartnerAName(partnerA?.name ?? 'Você');
    setPartnerBName(partnerB?.name ?? 'Parceiro(a)');
    setSplitRuleMode(state.household.settings.splitRuleMode);
    setSeedChoice(scenarioKey === 'clean_slate' ? 'clean_slate' : 'demo');
  }, [
    isOnboardingOpen,
    state.household,
    partnerA?.name,
    partnerB?.name,
    scenarioKey,
  ]);

  if (!isOnboardingOpen) return null;

  const isSolo = profileMode === 'individual_solo';

  const markOnboardingSeenAndClose = () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('junto_os_onboarding_seen_v1', '1');
      } catch {
        // Ignora erro de localStorage
      }
    }
    setOnboardingOpen(false);
  };

  const handleFinish = () => {
    completeOnboardingSetup({
      profileMode,
      experienceTier,
      householdName,
      partnerAName,
      partnerBName: isSolo ? undefined : partnerBName,
      splitRuleMode,
      seedChoice,
    });
    setOnboardingOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-wizard-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <JuntoMascot mood="sun_cheerful" size="sm" />
            <div>
              <h2
                id="onboarding-wizard-title"
                className="font-editorial text-lg font-bold text-[var(--text-primary)]"
              >
                Configuração Rápida Juntô
              </h2>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                Passo {step} de 4 · Leva menos de 60 segundos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={markOnboardingSeenAndClose}
              className="min-h-[38px] px-3 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
            >
              Pular por agora
            </button>
            <button
              type="button"
              onClick={markOnboardingSeenAndClose}
              aria-label="Fechar tour de configuração"
              className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Barra de progresso */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= step
                    ? 'bg-[var(--pop-lime)]'
                    : 'bg-[var(--bg-surface-elevated)]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Conteúdo da etapa */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
                  Bem-vindos ao Juntô! Qual momento descreve melhor vocês?
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  O Juntô adapta módulos, impostos e divisões automaticamente sem engessar seu uso.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PROFILE_CARDS.map((card) => {
                  const Icon = card.icon;
                  const active = profileMode === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setProfileMode(card.id)}
                      aria-pressed={active}
                      data-testid={`onboarding-profile-${card.id}`}
                      className={`rounded-2xl border p-4 text-left transition-all cursor-pointer space-y-2 ${
                        active
                          ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15 shadow-md'
                          : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Icon
                          className={`w-5 h-5 ${
                            active ? 'text-[#141518]' : card.accentClass
                          }`}
                        />
                        {active && <CheckCircle2 className="w-4 h-4 text-[#141518]" />}
                      </div>
                      <p className="text-sm font-bold">{card.title}</p>
                      <p
                        className={`text-xs leading-relaxed ${
                          active
                            ? 'text-[#141518]/80'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {card.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
                  Qual nível de profundidade vocês preferem ver hoje?
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Você pode alternar entre Essencial e Avançado a qualquer momento nos Ajustes.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setExperienceTier('essential')}
                  aria-pressed={experienceTier === 'essential'}
                  data-testid="onboarding-tier-essential"
                  className={`rounded-2xl border p-4 text-left space-y-2 cursor-pointer transition-all ${
                    experienceTier === 'essential'
                      ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15 shadow-md'
                      : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Sparkles className="w-5 h-5" />
                    {experienceTier === 'essential' && (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                  </div>
                  <p className="text-sm font-bold">Essencial (Direto ao Ponto)</p>
                  <p
                    className={`text-xs leading-relaxed ${
                      experienceTier === 'essential'
                        ? 'text-[#141518]/80'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Foco no Livre Hoje, ritmo de alimentação, contas protegidas e acerto simples do casal.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setExperienceTier('advanced')}
                  aria-pressed={experienceTier === 'advanced'}
                  data-testid="onboarding-tier-advanced"
                  className={`rounded-2xl border p-4 text-left space-y-2 cursor-pointer transition-all ${
                    experienceTier === 'advanced'
                      ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15 shadow-md'
                      : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Layers className="w-5 h-5" />
                    {experienceTier === 'advanced' && (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                  </div>
                  <p className="text-sm font-bold">Avançado (Cockpit Completo)</p>
                  <p
                    className={`text-xs leading-relaxed ${
                      experienceTier === 'advanced'
                        ? 'text-[#141518]/80'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Libera Simulador VPL à vista vs. parcelado, marcação a mercado nos 3 Potes e projeções de 24 meses.
                  </p>
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
                  Personalize o Espaço e Escolha Ponto de Partida
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Defina os nomes e escolha entre explorar com dados reais de exemplo ou iniciar do zero.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs sm:col-span-2">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Nome do Espaço
                  </span>
                  <input
                    type="text"
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                    placeholder={isSolo ? 'Meu Espaço' : 'Ex.: Marina & Rafael'}
                    className="w-full min-h-[42px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Seu Nome
                  </span>
                  <input
                    type="text"
                    value={partnerAName}
                    onChange={(e) => setPartnerAName(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)]"
                  />
                </label>

                {!isSolo && (
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-[var(--text-secondary)]">
                      Nome do(a) Parceiro(a)
                    </span>
                    <input
                      type="text"
                      value={partnerBName}
                      onChange={(e) => setPartnerBName(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)]"
                    />
                  </label>
                )}
              </div>

              {!isSolo && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Regra de Divisão do Casal
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSplitRuleMode('50_50')}
                      aria-pressed={splitRuleMode === '50_50'}
                      className={`min-h-[38px] px-4 rounded-full text-xs font-bold border cursor-pointer ${
                        splitRuleMode === '50_50'
                          ? 'bg-[var(--pop-cobalt)] text-white border-[var(--pop-cobalt)]'
                          : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      50 / 50 Igualitário
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitRuleMode('proportional')}
                      aria-pressed={splitRuleMode === 'proportional'}
                      className={`min-h-[38px] px-4 rounded-full text-xs font-bold border cursor-pointer ${
                        splitRuleMode === 'proportional'
                          ? 'bg-[var(--pop-cobalt)] text-white border-[var(--pop-cobalt)]'
                          : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      Proporcional à Renda
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Dados Iniciais
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSeedChoice('demo')}
                    aria-pressed={seedChoice === 'demo'}
                    className={`rounded-2xl border p-3.5 text-left cursor-pointer ${
                      seedChoice === 'demo'
                        ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <p className="text-xs font-bold">
                      Explorar com Dados de Demonstração
                    </p>
                    <p
                      className={`text-[11px] mt-1 ${
                        seedChoice === 'demo'
                          ? 'text-[#141518]/80'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      Vem com contas, parcelas e metas prontas para testar cada tela.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSeedChoice('clean_slate')}
                    aria-pressed={seedChoice === 'clean_slate'}
                    className={`rounded-2xl border p-3.5 text-left cursor-pointer ${
                      seedChoice === 'clean_slate'
                        ? 'bg-[var(--pop-lime)] text-[#141518] border-black/15'
                        : 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <p className="text-xs font-bold">
                      Começar com Conta Limpa (Do Zero)
                    </p>
                    <p
                      className={`text-[11px] mt-1 ${
                        seedChoice === 'clean_slate'
                          ? 'text-[#141518]/80'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      Espaço zerado pronto para seus lançamentos ou importação CSV/OFX.
                    </p>
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
                  As 3 Chaves do Juntô no seu dia a dia
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Tudo gira em torno de clareza imediata sem planilhas manuais.
                </p>
              </div>

              <div className="space-y-3">
                <div className="bento-subcard p-4 flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[var(--pop-emerald)]/20 text-[var(--text-emerald)] inline-flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      1. Livre Hoje (Liquidez Real Verificável)
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                      Já desconta contas fixas reservadas, impostos de plantão e fatura antes de mostrar quanto vocês podem gastar sem sustos.
                    </p>
                  </div>
                </div>

                <div className="bento-subcard p-4 flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[var(--pop-lime)] text-[#141518] inline-flex items-center justify-center shrink-0">
                    <Plus className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      2. Botão + (Omni-Input Inteligente)
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                      Digite natural — ex.: &ldquo;Mercado 180 pix casal&rdquo; ou &ldquo;Notebook 3600 10x&rdquo; — e o Juntô preenche categoria, cartão e divisão.
                    </p>
                  </div>
                </div>

                <div className="bento-subcard p-4 flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[var(--pop-cobalt)]/20 text-[var(--pop-cobalt)] inline-flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      3. Seus 3 Potes (Escudo → Sonhos → Liberdade)
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                      Primeiro blindamos meses essenciais no Escudo Patrimonial; depois aceleramos Sonhos e Liberdade financeira.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
              className="min-h-[42px] px-4 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3 | 4)}
              data-testid="onboarding-next-button"
              className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Continuar</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              data-testid="onboarding-finish-button"
              className="min-h-[42px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Concluir &amp; Entrar no Cockpit</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
