import { useState } from 'react';
import {
  Activity,
  Inbox,
  LogOut,
  Moon,
  Plus,
  Settings,
  Sun,
} from 'lucide-react';
import type { InstanceSummary } from '../types';
import { getAvatarColor, getInitials, statusLabel } from '../utils/format';

export type NavMode = 'dashboard' | 'unified' | 'instance' | 'settings';

interface InstanceRailProps {
  instances: InstanceSummary[];
  navMode: NavMode;
  selectedInstance: string | null;
  totalUnread: number;
  offlineCount: number;
  theme: 'dark' | 'light';
  onSelectDashboard: () => void;
  onSelectUnified: () => void;
  onSelectInstance: (name: string) => void;
  onOpenNewInstance: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onLogout: () => void;
}

export function InstanceRail({
  instances,
  navMode,
  selectedInstance,
  totalUnread,
  offlineCount,
  theme,
  onSelectDashboard,
  onSelectUnified,
  onSelectInstance,
  onOpenNewInstance,
  onOpenSettings,
  onToggleTheme,
  onLogout,
}: InstanceRailProps) {
  const [brokenPics, setBrokenPics] = useState<Record<string, boolean>>({});

  return (
    <nav className="instance-rail" aria-label="Navegación de líneas de WhatsApp">
      <div className="rail-section">
        <button
          id="nav-dashboard-btn"
          type="button"
          className={`rail-btn ${navMode === 'dashboard' ? 'active' : ''}`}
          onClick={onSelectDashboard}
          title="Panel de Salud de Líneas"
        >
          <Activity size={20} />
          {offlineCount > 0 && (
            <span
              className="rail-badge danger"
              title={`${offlineCount} línea(s) desconectada(s)`}
            >
              {offlineCount}
            </span>
          )}
        </button>

        <button
          id="nav-unified-btn"
          type="button"
          className={`rail-btn ${navMode === 'unified' ? 'active' : ''}`}
          onClick={onSelectUnified}
          title="Bandeja Unificada (todas las líneas)"
        >
          <Inbox size={20} />
          {totalUnread > 0 && (
            <span className="rail-badge">
              {totalUnread > 99 ? '99+' : totalUnread}
            </span>
          )}
        </button>
      </div>

      <div className="rail-divider" />

      <div className="rail-section rail-instances">
        {instances.map((inst, idx) => {
          const isActive =
            navMode === 'instance' && selectedInstance === inst.name;
          const shortcutHint = idx < 9 ? ` (Ctrl+${idx + 1})` : '';
          const showImg = Boolean(inst.profilePicUrl) && !brokenPics[inst.name];
          return (
            <button
              key={inst.name}
              id={`rail-instance-${inst.name}`}
              type="button"
              className={`rail-btn ${isActive ? 'active' : ''}`}
              onClick={() => onSelectInstance(inst.name)}
              title={`${inst.name} — ${statusLabel(inst.status)}${inst.phoneNumber ? ` · ${inst.phoneNumber}` : ''}${shortcutHint}`}
            >
              <div
                className="rail-avatar"
                style={{ backgroundColor: getAvatarColor(inst.name) }}
              >
                {showImg ? (
                  <img
                    src={inst.profilePicUrl!}
                    alt={inst.name}
                    onError={() =>
                      setBrokenPics((prev) => ({ ...prev, [inst.name]: true }))
                    }
                  />
                ) : (
                  getInitials(inst.name)
                )}
              </div>
              <span className={`rail-status-dot ${inst.status}`} />
              {inst.unreadCount > 0 && (
                <span className="rail-badge">
                  {inst.unreadCount > 99 ? '99+' : inst.unreadCount}
                </span>
              )}
            </button>
          );
        })}

        <button
          id="rail-add-instance-btn"
          type="button"
          className="rail-btn ghost"
          onClick={onOpenNewInstance}
          title="Vincular nueva línea (crear instancia)"
        >
          <Plus size={20} />
        </button>
      </div>

      <div className="rail-divider" />

      <div className="rail-section">
        <button
          id="rail-theme-btn"
          type="button"
          className="rail-btn ghost"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <button
          id="rail-settings-btn"
          type="button"
          className={`rail-btn ${navMode === 'settings' ? 'active' : 'ghost'}`}
          onClick={onOpenSettings}
          title="Configuración y Variables"
        >
          <Settings size={18} />
        </button>

        <button
          id="rail-logout-btn"
          type="button"
          className="rail-btn ghost"
          onClick={onLogout}
          title="Cerrar sesión"
        >
          <LogOut size={18} />
        </button>
      </div>
    </nav>
  );
}
