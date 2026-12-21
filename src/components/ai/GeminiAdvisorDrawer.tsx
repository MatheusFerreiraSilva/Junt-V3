import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import { useFirePortfolio } from '../../context/FirePortfolioContext';
import {
  buildCopilotFinancialSnapshot,
  buildContextualQuickPrompts,
} from '../../domain/copilotContextAndGuardrails';
import {
  askJuntoCopilot,
  isGeminiCloudAvailable,
  type AdvisorChatMessage,
  type AdvisorQuickAction,
} from '../../services/geminiAdvisorService';
import { JuntoMascot } from '../shared/JuntoMascot';

export interface GeminiAdvisorDrawerProps {
  onNavigateFlowTab?: (tab: 'ledger' | 'budgets' | 'calendar') => void;
  onOpenWealthMedicalTab?: (tab: 'medical' | 'wealth') => void;
}

const buildWelcomeText = (targetMonth: string, showMedical: boolean): string =>
  `Olá! Estou olhando os totais do seu mês (${targetMonth}) no Juntô. Pergunte sobre Livre Hoje, cartão, ${showMedical ? 'plantões, ' : ''}3 potes ou Liberdade & Carteira.`;

export const GeminiAdvisorDrawer: React.FC<GeminiAdvisorDrawerProps> = ({
  onNavigateFlowTab,
  onOpenWealthMedicalTab,
}) => {
  const { state, snapshot } = useFinanceData();
  const { fireState } = useFirePortfolio();
  const {
    isGeminiOpen,
    setGeminiOpen,
    setActiveDestination,
    openSubModule,
    openOmni,
    setImportOpen,
    setOnboardingOpen,
    targetMonth,
  } = useFinanceUI();

  const [cloudAvailable, setCloudAvailable] = useState<boolean>(() =>
    isGeminiCloudAvailable(),
  );
  const [chipsExpanded, setChipsExpanded] = useState<boolean>(true);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncNetwork = () => setCloudAvailable(isGeminiCloudAvailable());
    window.addEventListener('online', syncNetwork);
    window.addEventListener('offline', syncNetwork);
    syncNetwork();
    return () => {
      window.removeEventListener('online', syncNetwork);
      window.removeEventListener('offline', syncNetwork);
    };
  }, []);

  useEffect(() => {
    if (!isGeminiOpen || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setGeminiOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isGeminiOpen, setGeminiOpen]);

  const sanitizedSnapshot = useMemo(
    () => buildCopilotFinancialSnapshot(state, fireState, snapshot),
    [fireState, snapshot, state],
  );

  const quickQuestions = useMemo(
    () => buildContextualQuickPrompts(sanitizedSnapshot),
    [sanitizedSnapshot],
  );

  const [messages, setMessages] = useState<AdvisorChatMessage[]>(() => [
    {
      id: 'msg_welcome',
      role: 'assistant',
      source: cloudAvailable ? 'gemini_cloud' : 'local_copilot_engine',
      mode: cloudAvailable ? 'cloud_gemini' : 'offline_local',
      text: buildWelcomeText(targetMonth, snapshot.visibilityFlags.showMedicalModule),
      suggestedActions: [
        { id: 'welcome_cockpit', label: 'Ver Cockpit', actionType: 'navigate_cockpit' },
        { id: 'welcome_omni', label: 'Lançar com +', actionType: 'open_omni' },
      ],
    },
  ]);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 0 || prev[0]?.id !== 'msg_welcome') return prev;
      return [
        {
          ...prev[0],
          text: buildWelcomeText(targetMonth, snapshot.visibilityFlags.showMedicalModule),
        },
        ...prev.slice(1),
      ];
    });
  }, [snapshot.visibilityFlags.showMedicalModule, targetMonth]);

  useEffect(() => {
    if (!isGeminiOpen) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isGeminiOpen, messages.length, isLoading]);

  if (!isGeminiOpen) return null;

  const copyTextSafely = async (text: string, id: string) => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch { /* fallback abaixo */ }
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.readOnly = true;
        ta.className = 'fixed opacity-0 pointer-events-none';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch { copied = false; }
    }
    if (copied) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2200);
    }
  };

  const NAV_SUBMODULES: Partial<
    Record<AdvisorQuickAction['actionType'], Parameters<typeof openSubModule>>
  > = {
    navigate_cockpit: ['cockpit', 'overview'],
    navigate_credit: ['operations', 'credit'],
    navigate_wealth: ['wealth', 'pots'],
    navigate_fire_portfolio: ['wealth', 'fire_portfolio'],
    navigate_fire_freedom: ['wealth', 'fire_freedom'],
    navigate_couple: ['strategy', 'couple_sync'],
  };

  const handleExecuteAction = async (action: AdvisorQuickAction) => {
    const mapped = NAV_SUBMODULES[action.actionType];
    if (mapped) {
      openSubModule(...mapped);
      setGeminiOpen(false);
      return;
    }
    if (action.actionType === 'navigate_flow') {
      if (onNavigateFlowTab) onNavigateFlowTab('budgets');
      else openSubModule('operations', 'budgets_rollover');
      setGeminiOpen(false);
    } else if (action.actionType === 'navigate_medical') {
      if (!snapshot.visibilityFlags.showMedicalModule) openSubModule('cockpit', 'overview');
      else if (onOpenWealthMedicalTab) onOpenWealthMedicalTab('medical');
      else openSubModule('operations', 'shifts');
      setGeminiOpen(false);
    } else if (action.actionType === 'open_omni') {
      setGeminiOpen(false);
      openOmni();
    } else if (action.actionType === 'open_import') {
      setGeminiOpen(false);
      setImportOpen(true);
    } else if (action.actionType === 'open_onboarding') {
      setGeminiOpen(false);
      setOnboardingOpen(true);
    } else if (action.actionType === 'copy_whatsapp') {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await copyTextSafely(snapshot.couple.copilotWhatsAppText, action.id);
      } else {
        setActiveDestination('couple_hub');
        setGeminiOpen(false);
      }
    }
  };

  const handleSendQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isLoading) return;

    const userMessage: AdvisorChatMessage = {
      id: `u_${Date.now().toString(36)}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setChipsExpanded(false);
    setInputValue('');
    setIsLoading(true);

    try {
      const reply = await askJuntoCopilot({
        question: trimmed,
        history: nextHistory,
        snapshot,
        state,
        fireState,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now().toString(36)}`,
          role: 'assistant',
          text: reply.replyText,
          source: reply.source,
          mode: reply.mode,
          hadInvestmentGuardrailNotice: reply.hadInvestmentGuardrailNotice,
          suggestedActions: reply.suggestedActions,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSendQuestion(inputValue);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gemini-advisor-title"
      data-testid="junto-copilot-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
    >
      <div className="w-full sm:max-w-md h-[100dvh] flex flex-col bg-[var(--bg-surface)] border-l border-[var(--border-strong)] shadow-2xl overflow-hidden">
        {/* Cabeçalho Oficial Copiloto Juntô */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-3 min-w-0">
            <JuntoMascot mood="flower_wink" size="sm" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="gemini-advisor-title"
                  className="font-editorial text-lg font-bold text-[var(--text-primary)] truncate"
                >
                  Copiloto Juntô
                </h2>
                <span
                  data-testid="advisor-mode-badge"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                    cloudAvailable
                      ? 'bg-[#10B981]/15 border-[#10B981]/35 text-[var(--text-emerald)]'
                      : 'bg-[#4B6BFB]/15 border-[#4B6BFB]/35 text-[var(--pop-cobalt)]'
                  }`}
                >
                  {cloudAvailable ? (
                    <Sparkles className="w-3 h-3" />
                  ) : (
                    <WifiOff className="w-3 h-3" />
                  )}
                  <span>{cloudAvailable ? 'IA conectada' : 'Modo offline'}</span>
                </span>
              </div>

              <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                <ShieldCheck className="w-3 h-3 text-[var(--text-emerald)] shrink-0" />
                <span>Organização educativa · sem recomendação de ativos</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setGeminiOpen(false)}
            aria-label="Fechar Copiloto Juntô"
            data-testid="copilot-close-btn"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sugestões Contextuais */}
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40">
          <button
            type="button"
            onClick={() => setChipsExpanded((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] cursor-pointer"
          >
            <span>Perguntas rápidas ({targetMonth})</span>
            {chipsExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
          {chipsExpanded && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {quickQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void handleSendQuestion(q)}
                  className="min-h-[34px] px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--pop-cobalt)] text-[11px] font-semibold text-[var(--text-primary)] text-left cursor-pointer transition-colors disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Histórico de Conversa */}
        <div
          className="flex-1 overflow-y-auto p-4 space-y-3"
          data-testid="advisor-messages-feed"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed tabular-nums space-y-2 ${
                  msg.role === 'user'
                    ? 'bg-[var(--pop-lime)] text-[#141518] font-semibold rounded-br-sm'
                    : 'bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-bl-sm'
                }`}
              >
                {msg.role === 'assistant' && msg.id !== 'msg_welcome' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[var(--border-subtle)]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {msg.mode === 'offline_local' && (
                        <span className="px-2 py-0.5 rounded-full bg-[#4B6BFB]/12 border border-[#4B6BFB]/30 text-[10px] font-bold text-[var(--pop-cobalt)]">
                          Modo offline · cálculo local
                        </span>
                      )}
                      {msg.hadInvestmentGuardrailNotice && (
                        <span className="px-2 py-0.5 rounded-full bg-[#D97706]/15 border border-[#D97706]/35 text-[10px] font-bold text-[var(--text-marigold)]">
                          Educativo CVM
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void copyTextSafely(msg.text, `copy_${msg.id}`)}
                      aria-label="Copiar resposta do Copiloto"
                      className="min-h-[28px] px-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === `copy_${msg.id}` ? (
                        <>
                          <Check className="w-3 h-3 text-[var(--text-emerald)]" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                <p className="whitespace-pre-line break-words">{msg.text}</p>

                {msg.role === 'assistant' &&
                  msg.suggestedActions &&
                  msg.suggestedActions.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
                      {msg.suggestedActions.map((act) => {
                        const isCopied = copiedId === act.id;
                        return (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => void handleExecuteAction(act)}
                            className="min-h-[34px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:border-[var(--pop-lime)] text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3 h-3 text-[var(--text-emerald)]" />
                                <span>Copiado!</span>
                              </>
                            ) : (
                              <>
                                <span>{act.label}</span>
                                <ArrowRight className="w-3 h-3" />
                              </>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex items-start">
              <div className="rounded-2xl rounded-bl-sm bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)] inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--pop-cobalt)]" />
                <span>Organizando seus números...</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Privacidade & Input */}
        <div className="px-4 pt-2 pb-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
          <p className="text-[10px] text-[var(--text-secondary)] leading-tight">
            Privacidade: enviamos apenas totais do mês — sem nome, e-mail, CPF ou rascunhos.
          </p>

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Pergunte sobre mês, cartão, potes ou Liberdade..."
              aria-label="Perguntar ao Copiloto Juntô"
              data-testid="copilot-input"
              className="flex-1 min-w-0 min-h-[44px] rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-4 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              aria-label="Enviar pergunta ao Copiloto Juntô"
              data-testid="copilot-send-btn"
              className="min-h-[44px] min-w-[44px] px-4 rounded-full bg-[var(--pop-lime)] text-[#141518] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Enviar</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
