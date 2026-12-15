import React, { useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import type { MonthKey } from '../../types/finance';
import { BentoCard } from '../shared/BentoCard';

export interface CopilotWhatsAppCardProps {
  copilotWhatsAppText: string;
  monthKey: MonthKey;
}

export const CopilotWhatsAppCard: React.FC<CopilotWhatsAppCardProps> = ({
  copilotWhatsAppText,
  monthKey,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    let success = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(copilotWhatsAppText);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = copilotWhatsAppText;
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
      title="Modo Copiloto · Resumo WhatsApp"
      subtitle={`Conversa empática do fechamento ${monthKey} para compartilhar sem planilhas`}
      rightAction={
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--text-emerald)]/15 text-[var(--text-emerald)] text-xs font-bold">
          <MessageCircle className="w-3.5 h-3.5" />
          <span>Pronto para enviar</span>
        </span>
      }
    >
      <div className="space-y-4">
        <div
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 sm:p-5 relative"
          aria-label="Prévia da mensagem para WhatsApp"
        >
          <p className="text-xs sm:text-sm text-[var(--text-primary)] whitespace-pre-line leading-relaxed">
            {copilotWhatsAppText}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-secondary)]">
            {copied
              ? 'Copiado! Agora é só colar na conversa do WhatsApp com seu par.'
              : 'Mantém apenas os números essenciais e o próximo passo acordado.'}
          </p>

          <button
            type="button"
            onClick={handleCopy}
            data-testid="copy-copilot-whatsapp-btn"
            className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Resumo copiado!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copiar Resumo para WhatsApp</span>
              </>
            )}
          </button>
        </div>
      </div>
    </BentoCard>
  );
};
