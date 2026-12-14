import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Bell,
  Info,
  X,
} from 'lucide-react';
import { useFinanceData, useFinanceUI } from '../../context/FinanceContext';
import type { NotificationItem } from '../../types/finance';
import type { NavDestination } from '../ui/FloatingPillDock';
import { JuntoMascot } from './JuntoMascot';

function mapRouteToDestination(
  route?: NotificationItem['actionRoute'],
): NavDestination {
  switch (route) {
    case 'flow':
      return 'flow';
    case 'credit':
      return 'credit';
    case 'medical':
    case 'wealth':
      return 'wealth_medical';
    case 'couple':
      return 'couple_hub';
    case 'cockpit':
    default:
      return 'cockpit';
  }
}

const ROUTE_CTA_LABEL: Record<
  NonNullable<NotificationItem['actionRoute']>,
  string
> = {
  cockpit: 'Ir para Cockpit',
  flow: 'Ver no Fluxo',
  credit: 'Abrir Crédito',
  medical: 'Abrir Plantões',
  wealth: 'Ver Protocolo X',
  couple: 'Abrir Hub do Casal',
};

export const NotificationDrawer: React.FC = () => {
  const { snapshot } = useFinanceData();
  const {
    isNotificationsOpen,
    setNotificationsOpen,
    setActiveDestination,
    markNotificationRead,
  } = useFinanceUI();

  if (!isNotificationsOpen) return null;

  const notifications = snapshot.notifications;

  const handleAction = (item: NotificationItem) => {
    markNotificationRead(item.id);
    if (item.actionRoute) {
      setActiveDestination(mapRouteToDestination(item.actionRoute));
    }
    setNotificationsOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
    >
      <div
        className="flex-1"
        onClick={() => setNotificationsOpen(false)}
        aria-hidden="true"
      />
      <aside className="w-full max-w-md h-full bg-[var(--bg-surface)] border-l border-[var(--border-strong)] p-5 sm:p-6 flex flex-col justify-between shadow-2xl overflow-y-auto">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--pop-coral)]">
                <Bell className="w-5 h-5" />
              </span>
              <div>
                <h2
                  id="notifications-drawer-title"
                  className="font-editorial text-lg font-bold text-[var(--text-primary)]"
                >
                  Central de Alertas
                </h2>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {notifications.length === 0
                    ? 'Nenhum alerta ativo neste ciclo'
                    : `${notifications.length} alerta(s) priorizados pelo motor`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setNotificationsOpen(false)}
              aria-label="Fechar central de alertas"
              className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {notifications.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-6 text-center space-y-3">
              <div className="flex justify-center">
                <JuntoMascot mood="sun_cheerful" size="md" />
              </div>
              <p className="font-editorial text-base font-bold text-[var(--text-primary)]">
                Tudo sob controle por aqui
              </p>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Sem vales de caixa, estouros de orçamento ou duplicidades
                pendentes na competência atual.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {notifications.map((item) => {
                const SeverityIcon =
                  item.severity === 'critical'
                    ? AlertOctagon
                    : item.severity === 'warning'
                      ? AlertTriangle
                      : Info;

                const severityLabel =
                  item.severity === 'critical'
                    ? 'Crítico'
                    : item.severity === 'warning'
                      ? 'Atenção'
                      : 'Info';

                const severityStyle =
                  item.severity === 'critical'
                    ? 'text-[var(--pop-coral)]'
                    : item.severity === 'warning'
                      ? 'text-[var(--text-marigold)]'
                      : 'text-[var(--pop-cobalt)]';

                return (
                  <li
                    key={item.id}
                    className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 space-y-2.5 ${
                      item.isRead ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-bold ${severityStyle}`}
                      >
                        <SeverityIcon className="w-4 h-4 shrink-0" />
                        <span>{severityLabel}</span>
                      </span>
                      <span className="text-[var(--text-secondary)] tabular-nums">
                        {item.isRead ? 'Lido' : 'Novo'}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {item.message}
                      </p>
                    </div>

                    {item.actionRoute && (
                      <div className="pt-1 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => handleAction(item)}
                          className="min-h-[36px] px-3.5 rounded-full bg-[var(--pop-lime)] text-[#141518] text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 transition-all whitespace-nowrap cursor-pointer"
                        >
                          <span>{ROUTE_CTA_LABEL[item.actionRoute]}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="pt-4 mt-6 border-t border-[var(--border-subtle)] flex justify-end">
          <button
            type="button"
            onClick={() => setNotificationsOpen(false)}
            className="min-h-[44px] px-5 rounded-full bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] text-sm font-semibold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </aside>
    </div>
  );
};
