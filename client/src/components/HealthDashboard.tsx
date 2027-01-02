import { useState } from 'react';
import {
  Activity,
  MessageSquare,
  MessageSquarePlus,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { HealthStats, InstanceSummary } from '../types';
import {
  formatRelativeActivity,
  getAvatarColor,
  getInitials,
  statusLabel,
} from '../utils/format';
import { PullToRefresh } from './PullToRefresh';

interface HealthDashboardProps {
  instances: InstanceSummary[];
  health: HealthStats | null;
  refreshing: boolean;
  onRefresh: () => Promise<void> | void;
  onSelectInstance: (name: string) => void;
  onOpenQr: (name: string) => void;
  onRestartInstance: (name: string) => Promise<void>;
  onOpenNewInstance: () => void;
  onOpenNewChat: () => void;
  onOpenUnified: () => void;
}

export function HealthDashboard({
  instances,
  health,
  refreshing,
  onRefresh,
  onSelectInstance,
  onOpenQr,
  onRestartInstance,
  onOpenNewInstance,
  onOpenNewChat,
  onOpenUnified,
}: HealthDashboardProps) {
  const [busyInstance, setBusyInstance] = useState<string | null>(null);

  async function handleRestart(name: string) {
    setBusyInstance(name);
    try {
      await onRestartInstance(name);
    } finally {
      setBusyInstance(null);
    }
  }

  return (
    <PullToRefresh onRefresh={onRefresh} className="dashboard-scroll">
      <div className="dashboard-container">
        <header className="dashboard-header">
          <div>
            <h1>Estado de Líneas de WhatsApp</h1>
            <p>
              Monitoreá la salud de todas tus instancias de Evolution API v2 y
              reconectá líneas caídas en un clic.
            </p>
          </div>
          <div className="header-actions">
            <button
              id="dashboard-new-chat-btn"
              type="button"
              className="btn btn-secondary"
              onClick={onOpenNewChat}
              disabled={!instances.some((i) => i.status === 'open')}
            >
              <MessageSquarePlus size={15} />
              Nuevo chat
            </button>
            <button
              id="dashboard-refresh-btn"
              type="button"
              className="btn btn-secondary"
              onClick={() => void onRefresh()}
              disabled={refreshing}
            >
              <RefreshCw size={15} />
              {refreshing ? 'Actualizando...' : 'Actualizar'}
            </button>
            <button
              id="dashboard-new-instance-btn"
              type="button"
              className="btn btn-primary"
              onClick={onOpenNewInstance}
            >
              <Plus size={16} />
              Nueva línea
            </button>
          </div>
        </header>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">
              <span>Total líneas</span>
              <Activity size={15} />
            </div>
            <div className="stat-value">
              {health?.totalInstances ?? instances.length}
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Conectadas</span>
              <Wifi size={15} />
            </div>
            <div className="stat-value online">{health?.onlineCount ?? 0}</div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Desconectadas</span>
              <WifiOff size={15} />
            </div>
            <div className="stat-value offline">{health?.offlineCount ?? 0}</div>
          </div>

          <div
            className="stat-card"
            style={{ cursor: 'pointer' }}
            onClick={onOpenUnified}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onOpenUnified();
            }}
          >
            <div className="stat-label">
              <span>Mensajes sin leer</span>
              <MessageSquare size={15} />
            </div>
            <div className="stat-value accent">{health?.totalUnread ?? 0}</div>
          </div>
        </div>

        {instances.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 24 }}>
            <div className="empty-state-icon">
              <MessageSquare size={26} />
            </div>
            <h2>No se encontraron instancias</h2>
            <p>
              Verificá la configuración de tu Evolution API v2 o creá una nueva
              instancia para vincular tu primera línea.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onOpenNewInstance}
            >
              <Plus size={16} />
              Crear instancia
            </button>
          </div>
        ) : (
          <div className="instances-grid">
            {instances.map((inst) => (
              <article key={inst.name} className="instance-card">
                <div className="instance-card-top">
                  <div
                    className="avatar-circle"
                    style={{ backgroundColor: getAvatarColor(inst.name) }}
                  >
                    {inst.profilePicUrl ? (
                      <img src={inst.profilePicUrl} alt={inst.name} />
                    ) : (
                      getInitials(inst.name)
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h2 className="instance-card-title">{inst.name}</h2>
                    <div className="instance-card-phone">
                      {inst.phoneNumber || inst.profileName || 'Sin número vinculado'}
                    </div>
                  </div>
                  <span className={`status-badge ${inst.status}`}>
                    <span className="status-dot-inline" />
                    {statusLabel(inst.status)}
                  </span>
                </div>

                <div className="instance-meta-row">
                  <span>
                    Actividad: <strong>{formatRelativeActivity(inst.lastActivityAt)}</strong>
                  </span>
                  <span>
                    Sin leer: <strong>{inst.unreadCount}</strong>
                  </span>
                </div>

                <div className="instance-card-actions">
                  {inst.status === 'open' ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-flex"
                      onClick={() => onSelectInstance(inst.name)}
                    >
                      <MessageSquare size={15} />
                      Ver chats
                    </button>
                  ) : (
                    <button
                      id={`reconnect-qr-${inst.name}`}
                      type="button"
                      className="btn btn-primary btn-flex"
                      onClick={() => onOpenQr(inst.name)}
                    >
                      <QrCode size={15} />
                      Escanear QR
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleRestart(inst.name)}
                    disabled={busyInstance === inst.name}
                    title="Reiniciar instancia"
                  >
                    <RotateCcw size={15} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </PullToRefresh>
  );
}
