import { useMemo, useState } from 'react';
import { CheckCheck, MessageSquarePlus, RefreshCw, Search } from 'lucide-react';
import type { ChatSummary, InstanceSummary } from '../types';
import { formatTimeShort, getAvatarColor, getInitials } from '../utils/format';
import { PullToRefresh } from './PullToRefresh';

interface UnifiedInboxProps {
  chats: ChatSummary[];
  instances: InstanceSummary[];
  loading: boolean;
  selectedChatKey: string | null;
  onSelectChat: (chat: ChatSummary) => void;
  onRefresh: () => Promise<void> | void;
  onOpenNewChat: () => void;
}

export function UnifiedInbox({
  chats,
  instances,
  loading,
  selectedChatKey,
  onSelectChat,
  onRefresh,
  onOpenNewChat,
}: UnifiedInboxProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'replies'>('all');
  const [instanceFilter, setInstanceFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats.filter((c) => {
      if (filter === 'unread' && c.unreadCount === 0) return false;
      if (filter === 'replies' && c.lastMessageFromMe) return false;
      if (instanceFilter !== 'ALL' && c.instanceName !== instanceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phoneNumber.toLowerCase().includes(q) ||
        c.instanceName.toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [chats, query, filter, instanceFilter]);

  return (
    <aside className="chat-sidebar">
      <div className="sidebar-header">
        <div className="sidebar-title-row">
          <div>
            <h1 className="sidebar-title">Bandeja Unificada</h1>
            <div className="sidebar-subtitle">
              Todas las líneas conectadas en un solo lugar
            </div>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={onOpenNewChat}
              title="Iniciar chat nuevo por número"
            >
              <MessageSquarePlus size={17} />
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
            placeholder="Buscar cliente, línea o mensaje..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="filter-pills">
          <button
            type="button"
            className={`pill-btn ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            Todos
          </button>
          <button
            type="button"
            className={`pill-btn ${filter === 'unread' ? 'active' : ''}`}
            onClick={() => setFilter('unread')}
          >
            Sin leer
          </button>
          <button
            type="button"
            className={`pill-btn ${filter === 'replies' ? 'active' : ''}`}
            onClick={() => setFilter('replies')}
          >
            Respuestas
          </button>
        </div>

        {instances.length > 1 && (
          <div className="filter-pills">
            <button
              type="button"
              className={`pill-btn ${instanceFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setInstanceFilter('ALL')}
            >
              Todas las líneas
            </button>
            {instances
              .filter((i) => i.status === 'open')
              .map((inst) => (
                <button
                  key={inst.name}
                  type="button"
                  className={`pill-btn ${instanceFilter === inst.name ? 'active' : ''}`}
                  onClick={() => setInstanceFilter(inst.name)}
                >
                  {inst.name}
                </button>
              ))}
          </div>
        )}
      </div>

      <PullToRefresh onRefresh={onRefresh} className="chat-list-scroll">
        {loading && chats.length === 0 ? (
          <div className="empty-state">
            <p>Cargando conversaciones...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <p>No hay conversaciones con ese filtro.</p>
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
                  <span className="instance-tag">
                    <span
                      className="status-dot-inline"
                      style={{ color: getAvatarColor(chat.instanceName) }}
                    />
                    {chat.instanceName}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </PullToRefresh>
    </aside>
  );
}
