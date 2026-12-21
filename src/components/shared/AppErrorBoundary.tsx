import React from 'react';
import { Home, RefreshCw, ShieldAlert, WifiOff } from 'lucide-react';
import {
  getChunkFallbackCopy,
  isDynamicImportChunkError,
} from '../../domain/perfAndA11yHelpers';
import { clearAllLocalStorage } from '../../services/storagePersistence';
import { JuntoMascot } from './JuntoMascot';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  public state: AppErrorBoundaryState = {
    hasError: false,
    isChunkError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      isChunkError: isDynamicImportChunkError(error),
      errorMessage: error.message || 'Ocorreu uma falha inesperada na tela.',
    };
  }

  public componentDidCatch(error: Error): void {
    // Mantém erro acessível sem expor stack técnica para o usuário final
    this.setState((prev) => ({
      ...prev,
      isChunkError: prev.isChunkError || isDynamicImportChunkError(error),
      errorMessage: error.message || prev.errorMessage,
    }));
  }

  private handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleReturnHome = (): void => {
    this.setState({
      hasError: false,
      isChunkError: false,
      errorMessage: '',
    });
  };

  private handleResetSafeScenario = (): void => {
    clearAllLocalStorage();
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false;
    const chunkCopy = this.state.isChunkError
      ? getChunkFallbackCopy(isOffline)
      : null;

    return (
      <div
        data-theme="obsidian_dark"
        className="junto-canvas min-h-screen flex items-center justify-center p-4 sm:p-6 font-ui text-[var(--text-primary)]"
      >
        <section
          role="alert"
          aria-live="assertive"
          aria-labelledby="app-error-boundary-title"
          data-testid="app-error-boundary-screen"
          className={`w-full max-w-lg rounded-3xl bg-[var(--bg-surface)] border p-6 sm:p-8 shadow-2xl space-y-5 text-center ${
            chunkCopy
              ? 'border-[var(--pop-cobalt)]/45'
              : 'border-[var(--pop-coral)]/50'
          }`}
        >
          <div className="flex justify-center">
            <JuntoMascot
              mood={chunkCopy ? 'cloud_calm' : 'coral_alert'}
              size="md"
              animate={false}
            />
          </div>

          <div className="space-y-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                chunkCopy
                  ? 'bg-[var(--pop-cobalt)]/15 text-[#7C95FF]'
                  : 'bg-[var(--pop-coral)]/15 text-[var(--text-coral)]'
              }`}
            >
              {chunkCopy?.tone === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              <span>
                {chunkCopy
                  ? chunkCopy.tone === 'offline'
                    ? 'Acesso Offline'
                    : 'Atualização Disponível'
                  : 'Modo de Recuperação Segura'}
              </span>
            </span>

            <h1
              id="app-error-boundary-title"
              className="font-editorial text-2xl font-bold text-[var(--text-primary)]"
            >
              {chunkCopy
                ? chunkCopy.title
                : 'Ops! Algo interrompeu a tela do Juntô'}
            </h1>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {chunkCopy
                ? chunkCopy.description
                : 'Seus dados financeiros continuam protegidos. Você pode tentar recarregar a interface ou restaurar o cenário padrão limpo.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              data-testid="error-boundary-reload-btn"
              className="min-h-[44px] px-5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 hover:brightness-95 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>
                {chunkCopy
                  ? chunkCopy.primaryActionLabel
                  : 'Tentar Recarregar Interface'}
              </span>
            </button>

            {chunkCopy ? (
              <button
                type="button"
                onClick={this.handleReturnHome}
                className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs sm:text-sm font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 hover:border-[var(--border-strong)] cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>{chunkCopy.secondaryActionLabel}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={this.handleResetSafeScenario}
                className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                Restaurar Cenário Padrão Seguro
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }
}
