import { useEffect } from 'react';
import { useFinanceActions, useFinanceUI } from '../context/FinanceContext';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * Gerenciador global de atalhos de teclado do Juntô (Etapa 19).
 * Bloqueia teclas simples dentro de campos de edição, mantendo Escape e Ctrl/Cmd+Z funcionais.
 */
export function useKeyboardShortcuts(): void {
  const {
    setActiveDestination,
    stepMonth,
    isCommandLauncherOpen,
    setCommandLauncherOpen,
    isOmniOpen,
    openOmni,
    closeOmni,
    isNotificationsOpen,
    setNotificationsOpen,
    isGeminiOpen,
    setGeminiOpen,
    isImportOpen,
    setImportOpen,
    isOnboardingOpen,
    setOnboardingOpen,
    isShortcutsOpen,
    setShortcutsOpen,
  } = useFinanceUI();
  const { undoLastAction } = useFinanceActions();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const editing = isEditableElement(event.target);

      // 0. Command Launcher Bento 2x2: Cmd/Ctrl + K (global, inclusive dentro de inputs)
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        setCommandLauncherOpen(!isCommandLauncherOpen);
        return;
      }

      // 1. Escape: fechamento em cascata da camada superior ativa
      if (event.key === 'Escape') {
        if (isCommandLauncherOpen) {
          event.preventDefault();
          setCommandLauncherOpen(false);
          return;
        }
        if (isShortcutsOpen) {
          event.preventDefault();
          setShortcutsOpen(false);
          return;
        }
        if (isOmniOpen) {
          event.preventDefault();
          closeOmni();
          return;
        }
        if (isGeminiOpen) {
          event.preventDefault();
          setGeminiOpen(false);
          return;
        }
        if (isNotificationsOpen) {
          event.preventDefault();
          setNotificationsOpen(false);
          return;
        }
        if (isImportOpen) {
          event.preventDefault();
          setImportOpen(false);
          return;
        }
        if (isOnboardingOpen) {
          event.preventDefault();
          setOnboardingOpen(false);
        }
        return;
      }

      // 2. Desfazer última ação: Ctrl/Cmd + Z (fora de campos de texto)
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'z'
      ) {
        if (!editing) {
          event.preventDefault();
          undoLastAction();
        }
        return;
      }

      // 3. Navegação temporal mensal: Alt + Seta Esquerda / Direita
      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          stepMonth(-1);
          return;
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          stepMonth(1);
          return;
        }
      }

      // 4. Atalhos de tecla única (ignorados em inputs/textareas/selects ou com modificadores)
      if (editing || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const keyLower = event.key.toLowerCase();

      if (event.key === '?' || (event.shiftKey && event.key === '/')) {
        event.preventDefault();
        setShortcutsOpen(!isShortcutsOpen);
        return;
      }

      if (keyLower === 'n' || event.key === '+') {
        event.preventDefault();
        openOmni();
        return;
      }

      if (keyLower === 'g') {
        event.preventDefault();
        setGeminiOpen(!isGeminiOpen);
        return;
      }

      if (keyLower === 'i') {
        event.preventDefault();
        setImportOpen(true);
        return;
      }

      switch (event.key) {
        case '1':
          event.preventDefault();
          setActiveDestination('cockpit');
          break;
        case '2':
          event.preventDefault();
          setActiveDestination('flow');
          break;
        case '3':
          event.preventDefault();
          setActiveDestination('credit');
          break;
        case '4':
          event.preventDefault();
          setActiveDestination('wealth_medical');
          break;
        case '5':
          event.preventDefault();
          setActiveDestination('couple_hub');
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    closeOmni,
    isCommandLauncherOpen,
    isGeminiOpen,
    isImportOpen,
    isNotificationsOpen,
    isOmniOpen,
    isOnboardingOpen,
    isShortcutsOpen,
    openOmni,
    setActiveDestination,
    setCommandLauncherOpen,
    setGeminiOpen,
    setImportOpen,
    setNotificationsOpen,
    setOnboardingOpen,
    setShortcutsOpen,
    stepMonth,
    undoLastAction,
  ]);
}
