import React, { useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import type { MonthKey } from '../../types/finance';
import { BentoCard } from '../shared/BentoCard';

export interface CopilotWhatsAppCardProps {
  copilotWhatsAppText: string;
  briefWhatsAppText?: string;
  monthKey: MonthKey;
  detailedLabel?: string;
}

export const CopilotWhatsAppCard: React.FC<CopilotWhatsAppCardProps> = ({
  copilotWhatsAppText,
  briefWhatsAppText,
  monthKey,
  detailedLabel = 'Resumo da família',
}) => {
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<'detailed' | 'brief'>('detailed');

  const activeText =
    mode === 'brief' && briefWhatsAppText ? briefWhatsAppText : copilotWhatsAppText;

  const handleCopy = async () => {
    let success = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activeText);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = activeText;
        textarea.setAttribute('readonly', 'true');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        success = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        success = false;
      }
    }

    setCopied(true);
    window.setTimeout(() => setCopied(false), 3000);
  };

  return (
    <BentoCard
      title="Resumo pronto para WhatsApp"
      subtitle={`Texto montado no próprio Juntô para o fechamento ${monthKey} — sem robô nem envio automático`}
      rightAction={
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--text-emerald)]/15 text-[var(--text-emerald)] text-xs font-bold">
          <MessageCircle className="w-3.5 h-3.5" />
          <span>Copiar e colar</span>
        </span>
      }
    >
      <div className="space-y-4">
        <p
          data-testid="whatsapp-manual-only-note"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 px-3.5 py-2.5 text-xs text-[var(--text-secondary)] leading-relaxed"
        >
          Aqui não existe robô no WhatsApp, leitura automática de conversas nem
          dependência de IA: o Juntô só organiza um resumo calmo para você
          copiar com um toque e colar na conversa quando quiser.
        </p>

        {briefWhatsAppText && (
          <div
            role="group"
            aria-label="Formato do resumo para WhatsApp"
            className="inline-flex items-center p-0.5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
          >
            <button
              type="button"
              onClick={() => setMode('detailed')}
              aria-pressed={mode === 'detailed'}
              data-testid="whatsapp-mode-detailed"
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                mode === 'detailed'
                  ? 'bg-[var(--pop-lime)] text-[#141518]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{detailedLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('brief')}
              aria-pressed={mode === 'brief'}
              data-testid="whatsapp-mode-brief"
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                mode === 'brief'
                  ? 'bg-[var(--pop-lime)] text-[#141518]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Versão curta (sem nomes)
            </button>
          </div>
        )}

        <div
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 sm:p-5 relative"
          aria-label="Prévia da mensagem para WhatsApp"
        >
          <p className="text-xs sm:text-sm text-[var(--text-primary)] whitespace-pre-line leading-relaxed">
            {activeText}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            role="status"
            aria-live="polite"
            className={`text-xs ${
              copied
                ? 'font-bold text-[var(--text-emerald)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {copied
              ? 'Mensagem copiada — agora é só colar na conversa do WhatsApp com seu par.'
              : mode === 'brief'
                ? 'Versão direta sem nomes pessoais — apenas os totais do mês.'
                : 'Traz apenas os números essenciais e o próximo passo combinado.'}
          </p>

          <button
            type="button"
            onClick={handleCopy}
            data-testid="copy-copilot-whatsapp-btn"
            className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pop-cobalt)]"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Mensagem copiada</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copiar texto para WhatsApp</span>
              </>
            )}
          </button>
        </div>
      </div>
    </BentoCard>
  );
};
