import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Loader2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import {
  askJuntoAdvisor,
  getSuggestedQuestionsForProfile,
  isGeminiCloudAvailable,
  type AdvisorChatMessage,
  type AdvisorQuickAction,
} from '../../services/geminiAdvisorService';
import { JuntoMascot } from '../shared/JuntoMascot';

export interface GeminiAdvisorDrawerProps {
  onNavigateFlowTab?: (tab: 'ledger' | 'budgets' | 'calendar') => void;
  onOpenWealthMedicalTab?: (tab: 'medical' | 'wealth') => void;
}

export const GeminiAdvisorDrawer: React.FC<GeminiAdvisorDrawerProps> = ({
  onNavigateFlowTab,
  onOpenWealthMedicalTab,
}) => {
  const { state, snapshot } = useFinanceData();
  const {
    isGeminiOpen,
    setGeminiOpen,
    setActiveDestination,
    openOmni,
    setImportOpen,
    setOnboardingOpen,
    targetMonth,
  } = useFinanceUI();

  const cloudAvailable = isGeminiCloudAvailable();
  const quickQuestions = useMemo(
    () => getSuggestedQuestionsForProfile(state.household.profileMode),
    [state.household.profileMode],
  );

  const [messages, setMessages] = useState<AdvisorChatMessage[]>([
    {
      id: 'msg_welcome',
      role: 'assistant',
      source: cloudAvailable ? 'gemini_cloud' : 'local_copilot_engine',
      text: `Olá! Estou conectado ao resumo em tempo real de ${state.household.name} (${targetMonth}). Pergunte sobre seu Livre Hoje, fatura do cartão, plantões ou Escudo Patrimonial.`,
      suggestedActions: [
        {
          id: 'welcome_cockpit',
          label: 'Ver Cockpit',
          actionType: 'navigate_cockpit',
        },
        {
          id: 'welcome_omni',
          label: 'Lançar com +',
          actionType: 'open_omni',
        },
      ],
    },
  ]);

  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 0 || prev[0]?.id !== 'msg_welcome') return prev;
      const updatedFirst: AdvisorChatMessage = {
        ...prev[0],
        text: `Olá! Estou conectado ao resumo em tempo real de ${state.household.name} (${targetMonth}). Pergunte sobre seu Livre Hoje, fatura do cartão, plantões ou Escudo Patrimonial.`,
      };
      return [updatedFirst, ...prev.slice(1)];
    });
  }, [state.household.name, targetMonth]);

  useEffect(() => {
    if (!isGeminiOpen) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isGeminiOpen, messages.length, isLoading]);

  if (!isGeminiOpen) return null;

  const handleExecuteAction = async (action: AdvisorQuickAction) => {
    switch (action.actionType) {
      case 'navigate_cockpit':
        setActiveDestination('cockpit');
        setGeminiOpen(false);
        break;
      case 'navigate_flow':
        if (onNavigateFlowTab) {
          onNavigateFlowTab('budgets');
        } else {
          setActiveDestination('flow');
        }
        setGeminiOpen(false);
        break;
      case 'navigate_credit':
        setActiveDestination('credit');
        setGeminiOpen(false);
        break;
      case 'navigate_medical':
        if (onOpenWealthMedicalTab) {
          onOpenWealthMedicalTab('medical');
        }
        setActiveDestination('wealth_medical');
        setGeminiOpen(false);
        break;
      case 'navigate_wealth':
        if (onOpenWealthMedicalTab) {
          onOpenWealthMedicalTab('wealth');
        }
        setActiveDestination('wealth_medical');
        setGeminiOpen(false);
        break;
      case 'navigate_couple':
        setActiveDestination('couple_hub');
        setGeminiOpen(false);
        break;
      case 'open_omni':
        setGeminiOpen(false);
        openOmni();
        break;
      case 'open_import':
        setGeminiOpen(false);
        setImportOpen(true);
        break;
      case 'open_onboarding':
        setGeminiOpen(false);
        setOnboardingOpen(true);
        break;
      case 'copy_whatsapp':
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          try {
            await navigator.clipboard.writeText(
              snapshot.couple.copilotWhatsAppText,
            );
            setCopiedId(action.id);
            window.setTimeout(() => setCopiedId(null), 2200);
          } catch {
            setActiveDestination('couple_hub');
            setGeminiOpen(false);
          }
        } else {
          setActiveDestination('couple_hub');
          setGeminiOpen(false);
        }
        break;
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
    setInputValue('');
    setIsLoading(true);

    try {
      const reply = await askJuntoAdvisor({
        question: trimmed,
        history: nextHistory,
        snapshot,
        state,
      });

      const assistantMsg: AdvisorChatMessage = {
        id: `a_${Date.now().toString(36)}`,
        role: 'assistant',
        text: reply.replyText,
        source: reply.source,
        suggestedActions: reply.suggestedActions,
      };
      setMessages((prev) => [...prev, assistantMsg]);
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
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
    >
      <div className="w-full sm:max-w-md h-full flex flex-col bg-[var(--bg-surface)] border-l border-[var(--border-strong)] shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <JuntoMascot mood="flower_wink" size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="gemini-advisor-title"
                  className="font-editorial text-lg font-bold text-[var(--text-primary)] truncate"
                >
                  Consultor Juntô
                </h2>
              </div>
              <span
                data-testid="advisor-mode-badge"
                className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  cloudAvailable
                    ? 'bg-[var(--pop-emerald)]/15 border-[var(--pop-emerald)]/35 text-[var(--text-emerald)]'
                    : 'bg-[var(--pop-cobalt)]/15 border-[var(--pop-cobalt)]/35 text-[var(--pop-cobalt)]'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>
                  {cloudAvailable
                    ? 'Gemini Conectado'
                    : 'Modo Consultor Local'}
                </span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setGeminiOpen(false)}
            aria-label="Fechar Consultor Juntô"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Chips de perguntas rápidas */}
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/40">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
            Perguntas rápidas sobre {targetMonth}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isLoading}
                onClick={() => void handleSendQuestion(q)}
                className="min-h-[32px] px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--pop-pink)] text-[11px] font-semibold text-[var(--text-primary)] text-left cursor-pointer transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Histórico de Chat */}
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
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed tabular-nums ${
                  msg.role === 'user'
                    ? 'bg-[var(--pop-lime)] text-[#141518] font-semibold rounded-br-sm'
                    : 'bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-bl-sm'
                }`}
              >
                <p className="whitespace-pre-line">{msg.text}</p>

                {msg.role === 'assistant' &&
                  msg.suggestedActions &&
                  msg.suggestedActions.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
                      {msg.suggestedActions.map((act) => {
                        const isCopied = copiedId === act.id;
                        return (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => void handleExecuteAction(act)}
                            className="min-h-[32px] px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:border-[var(--pop-lime)] text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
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
                <Loader2 className="w-4 h-4 animate-spin text-[var(--pop-pink)]" />
                <span>Analisando seus números...</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2"
        >
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Pergunte sobre caixa, fatura, plantões..."
            aria-label="Perguntar ao Consultor Juntô"
            className="flex-1 min-h-[44px] rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-4 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isLoading}
            aria-label="Enviar pergunta ao Consultor Juntô"
            className="min-h-[44px] min-w-[44px] px-4 rounded-full bg-[var(--pop-pink)] text-[#141518] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </form>
      </div>
    </div>
  );
};
