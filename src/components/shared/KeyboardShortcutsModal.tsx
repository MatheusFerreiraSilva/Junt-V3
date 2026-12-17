import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useFinanceUI } from '../../context/FinanceContext';

interface ShortcutEntry {
  keys: string[];
  description: string;
}

const SHORTCUT_GROUPS: Array<{ title: string; items: ShortcutEntry[] }> = [
  {
    title: 'Navegação Rápida',
    items: [
      { keys: ['Ctrl / ⌘', 'K'], description: 'Abrir Command Launcher Bento 2x2' },
      { keys: ['1'], description: 'Ir para o Cockpit Executivo' },
      { keys: ['2'], description: 'Ir para o Hub de Fluxo' },
      { keys: ['3'], description: 'Ir para Crédito & Parcelas' },
      { keys: ['4'], description: 'Ir para Plantões / Protocolo X' },
      { keys: ['5'], description: 'Ir para Hub do Casal & Ajustes' },
    ],
  },
  {
    title: 'Lançamento, Extrato & IA',
    items: [
      { keys: ['N', '+'], description: 'Abrir Omni-Input Rápido' },
      { keys: ['G'], description: 'Abrir ou fechar Copiloto IA' },
      { keys: ['I'], description: 'Importar Extrato / Fatura (CSV/OFX)' },
    ],
  },
  {
    title: 'Tempo, Desfazer & Ajuda',
    items: [
      { keys: ['Alt', '← / →'], description: 'Retroceder ou avançar mês' },
      { keys: ['Ctrl / ⌘', 'Z'], description: 'Desfazer última ação' },
      { keys: ['?'], description: 'Abrir ou fechar este guia de atalhos' },
      { keys: ['Esc'], description: 'Fechar gaveta ou modal ativo' },
    ],
  },
];

export const KeyboardShortcutsModal: React.FC = () => {
  const { isShortcutsOpen, setShortcutsOpen } = useFinanceUI();

  if (!isShortcutsOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="keyboard-shortcuts-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        className="fixed inset-0"
        onClick={() => setShortcutsOpen(false)}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full sm:max-w-lg max-h-[88vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl bento-card-zenith">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[var(--pop-lime)] text-[#141518] inline-flex items-center justify-center shrink-0">
              <Keyboard className="w-5 h-5" />
            </span>
            <div>
              <h2
                id="keyboard-shortcuts-title"
                className="font-editorial text-lg font-bold text-[var(--text-primary)]"
              >
                Atalhos de Teclado
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Navegue pelo Juntô sem tirar as mãos do teclado
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            aria-label="Fechar guia de atalhos"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Lista de Grupos */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="space-y-2.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {group.title}
              </h3>

              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li
                    key={item.description}
                    className="bento-subcard px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <span className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">
                      {item.description}
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={k}>
                          {idx > 0 && item.keys.length === 2 && k === '+' && (
                            <span className="text-[10px] text-[var(--text-secondary)]">
                              ou
                            </span>
                          )}
                          <kbd className="min-w-[26px] px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[11px] font-mono font-bold text-[var(--text-primary)] text-center tabular-nums shadow-xs">
                            {k}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
          <span className="text-[11px] text-[var(--text-secondary)]">
            Atalhos de letra única ficam pausados durante digitação.
          </span>
          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold hover:brightness-95 cursor-pointer shrink-0"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};
