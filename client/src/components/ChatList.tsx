import { useMemo, useState } from 'react';
import {
  CheckCheck,
  MessageSquarePlus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  WifiOff,
} from 'lucide-react';
import type { ChatSummary, InstanceSummary } from '../types';
import {
  formatTimeShort,
  getAvatarColor,
  getInitials,
  statusLabel,
} from '../utils/format';
import { PullToRefresh } from './PullToRefresh';

interface ChatListProps {
  instance: InstanceSummary;
  chats: ChatSummary[];
  loading: boolean;
  selectedChatKey: string | null;
  onSelectChat: (chat: ChatSummary) => void;
  onRefresh: () => Promise<void> | void;
  onOpenQr: (instanceName: string) => void;
  onRestart: (instanceName: string) => Promise<void>;
  onMarkAllRead: (instanceName: string) => Promise<void>;
  onOpenNewChat: () => void;
}

export function ChatList({
  instance,
  chats,
  loading,
  selectedChatKey,
  onSelectChat,
  onRefresh,
  onOpenQr,
  onRestart,
  onMarkAllRead,
  onOpenNewChat,
}: ChatListProps) {
  const [query, setQuery] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats.filter((c) => {
      if (onlyUnread && c.unreadCount === 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phoneNumber.toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [chats, query, onlyUnread]);

  const unreadChatsCount = chats.filter((c) => c.unreadCount > 0).length;

  return (
    <aside className="chat-sidebar">
      <div className="sidebar-header">
        <div className="sidebar-title-row">
          <div style={{ minWidth: 0 }}>
            <h1 className="sidebar-title">{instance.name}</h1>
            <div className="sidebar-subtitle">
              {instance.phoneNumber || statusLabel(instance.status)}
            </div>
          </div>

          <div className="header-actions">
            {instance.status === 'open' && (
              <button
                type="button"
                className="icon-btn"
                onClick={onOpenNewChat}
                title="Iniciar chat nuevo por número"
              >
                <MessageSquarePlus size={17} />
              </button>
            )}
            {instance.status !== 'open' && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => onOpenQr(instance.name)}
                title="Escanear QR para reconectar"
              >
                <QrCode size={17} color="var(--status-offline)" />
              </button>
            )}
            {(unreadChatsCount > 0 || instance.unreadCount > 0) && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => void onMarkAllRead(instance.name)}
                title="Marcar todos como leídos"
              >
                <CheckCheck size={17} color="var(--accent-text)" />
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={() => void onRestart(instance.name)}
              title="Reiniciar instancia"
            >
              <RotateCcw size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => void onRefresh()}
              disabled={loading}
              title="Actualizar chats"
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>

        <div className="search-box">
          <Search size={15} color="var(--text-muted)" />
          <input
            type="text"
            placeholder="Buscar chat o número..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="filter-pills">
          <button
            type="button"
            className={`pill-btn ${!onlyUnread ? 'active' : ''}`}
            onClick={() => setOnlyUnread(false)}
          >
            Todos ({chats.length})
          </button>
          <button
            type="button"
            className={`pill-btn ${onlyUnread ? 'active' : ''}`}
            onClick={() => setOnlyUnread(true)}
          >
            Sin leer ({chats.filter((c) => c.unreadCount > 0).length})
          </button>
        </div>
      </div>

      {instance.status !== 'open' ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <WifiOff size={24} color="var(--status-offline)" />
          </div>
          <h3>Línea desconectada</h3>
          <p>
            Esta instancia no está conectada a WhatsApp en este momento. Escaneá
            el código QR para volver a activarla.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onOpenQr(instance.name)}
          >
            <QrCode size={16} />
            Conectar con QR
          </button>
        </div>
      ) : (
        <PullToRefresh onRefresh={onRefresh} className="chat-list-scroll">
          {loading && chats.length === 0 ? (
            <div className="empty-state">
              <p>Cargando chats...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <p>No hay conversaciones para mostrar.</p>
            </div>
          ) : (
            filtered.map((chat) => {
              const key = `${chat.instanceName}::${chat.remoteJid}`;
              const isActive = selectedChatKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`chat-item ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectChat(chat)}
                >
                  <div
                    className="avatar-circle"
                    style={{ backgroundColor: getAvatarColor(chat.remoteJid) }}
                  >
                    {chat.profilePicUrl ? (
                      <img src={chat.profilePicUrl} alt={chat.name} />
                    ) : (
                      getInitials(chat.name)
                    )}
                  </div>
                  <div className="chat-item-body">
                    <div className="chat-item-top">
                      <span className="chat-item-name">{chat.name}</span>
                      <span
                        className={`chat-item-time ${chat.unreadCount > 0 ? 'unread' : ''}`}
                      >
                        {formatTimeShort(chat.lastMessageTimestamp)}
                      </span>
                    </div>
                    <div className="chat-item-bottom">
                      <span className="chat-item-preview">
                        {chat.lastMessageFromMe && (
                          <CheckCheck
                            size={14}
                            color="var(--accent-text)"
                            style={{ flexShrink: 0 }}
                          />
                        )}
                        <span>{chat.lastMessageText || 'Sin mensajes'}</span>
                      </span>
                      {chat.unreadCount > 0 && (
                        <span className="unread-pill">{chat.unreadCount}</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </PullToRefresh>
      )}
    </aside>
  );
}
