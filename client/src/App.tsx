import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { io, type Socket } from 'socket.io-client';
import { api } from './api';
import { ChatList } from './components/ChatList';
import { ChatView } from './components/ChatView';
import { HealthDashboard } from './components/HealthDashboard';
import { InstanceRail, type NavMode } from './components/InstanceRail';
import { LoginScreen } from './components/LoginScreen';
import { NewChatModal } from './components/NewChatModal';
import { NewInstanceModal } from './components/NewInstanceModal';
import { QrModal } from './components/QrModal';
import { SettingsView } from './components/SettingsView';
import { UnifiedInbox } from './components/UnifiedInbox';
import {
  getNotificationPrefs,
  showBrowserNotification,
} from './utils/notifications';
import type {
  AuthState,
  ChatMessage,
  ChatSummary,
  HealthStats,
  InstanceSummary,
  QrCodePayload,
} from './types';

export function App() {
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('wac_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [instances, setInstances] = useState<InstanceSummary[]>([]);
  const [health, setHealth] = useState<HealthStats | null>(null);
  const [refreshingInstances, setRefreshingInstances] = useState(false);

  const [navMode, setNavMode] = useState<NavMode>('dashboard');
  const [selectedInstanceName, setSelectedInstanceName] = useState<string | null>(
    null
  );

  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [loadingChats, setLoadingChats] = useState(false);

  const [activeChat, setActiveChat] = useState<ChatSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [qrModalState, setQrModalState] = useState<{
    instanceName: string;
    initialQr?: QrCodePayload | null;
  } | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showNewChatModal, setShowNewChatModal] = useState(false);

  const activeChatRef = useRef<ChatSummary | null>(null);
  activeChatRef.current = activeChat;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('wac_theme', theme);
  }, [theme]);

  useEffect(() => {
    void api
      .getMe()
      .then((state) => setAuth(state))
      .catch(() => setAuth({ authenticated: false, demoMode: false }));
  }, []);

  const loadInstances = useCallback(async (force = false) => {
    setRefreshingInstances(true);
    try {
      const data = await api.getInstances(force);
      setInstances(data.instances);
      setHealth(data.health);
    } catch (err) {
      console.error('Error cargando instancias:', err);
    } finally {
      setRefreshingInstances(false);
    }
  }, []);

  const loadChatsForCurrentView = useCallback(
    async (mode: NavMode, instName: string | null) => {
      if (mode === 'dashboard' || mode === 'settings') return;
      setLoadingChats(true);
      try {
        if (mode === 'unified') {
          const res = await api.getUnifiedInbox();
          setChats(res.chats);
        } else if (instName) {
          const res = await api.getChats(instName);
          setChats(res.chats);
        }
      } catch (err) {
        console.error('Error cargando chats:', err);
      } finally {
        setLoadingChats(false);
      }
    },
    []
  );

  const loadMessages = useCallback(
    async (instanceName: string, remoteJid: string): Promise<ChatMessage[]> => {
      setLoadingMessages(true);
      try {
        const res = await api.getMessages(instanceName, remoteJid);
        setMessages(res.messages);
        return res.messages;
      } catch (err) {
        console.error('Error cargando mensajes:', err);
        return [];
      } finally {
        setLoadingMessages(false);
      }
    },
    []
  );

  // Initial load + Socket.IO when authenticated
  useEffect(() => {
    if (!auth?.authenticated) return;

    void loadInstances(true);

    const socket: Socket = io({
      withCredentials: true,
    });

    socket.on(
      'instances:updated',
      (payload: { instances: InstanceSummary[]; health: HealthStats }) => {
        setInstances(payload.instances);
        setHealth(payload.health);
      }
    );

    socket.on('message:new', (msg: ChatMessage) => {
      const current = activeChatRef.current;
      const isViewingThisChat =
        Boolean(current) &&
        current!.instanceName === msg.instanceName &&
        current!.remoteJid === msg.remoteJid;

      if (isViewingThisChat) {
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
        );
      }

      if (!msg.fromMe && (document.hidden || !isViewingThisChat)) {
        const prefs = getNotificationPrefs();
        if (prefs.enabled && prefs.onMessage) {
          const sender = msg.pushName || msg.remoteJid.split('@')[0];
          void showBrowserNotification(
            `${msg.instanceName} · ${sender}`,
            msg.text || `[${msg.type}]`,
            `msg-${msg.instanceName}-${msg.remoteJid}`
          );
        }
      }

      // Refresh chat preview list
      setChats((prev) => {
        const idx = prev.findIndex(
          (c) =>
            c.instanceName === msg.instanceName && c.remoteJid === msg.remoteJid
        );
        if (idx === -1) return prev;
        const updated = [...prev];
        const existing = updated[idx];
        updated[idx] = {
          ...existing,
          lastMessageText: msg.text || `[${msg.type}]`,
          lastMessageFromMe: msg.fromMe,
          lastMessageTimestamp: msg.timestamp,
          unreadCount:
            msg.fromMe || isViewingThisChat ? 0 : existing.unreadCount + 1,
        };
        updated.sort((a, b) => b.lastMessageTimestamp - a.lastMessageTimestamp);
        return updated;
      });
    });

    socket.on(
      'instance:alert',
      (alert: {
        type: 'disconnect' | 'reconnect';
        instanceName: string;
        phoneNumber?: string | null;
      }) => {
        const prefs = getNotificationPrefs();
        if (prefs.enabled && prefs.onDisconnect) {
          const title =
            alert.type === 'disconnect'
              ? `🔴 Línea desconectada: ${alert.instanceName}`
              : `🟢 Línea reconectada: ${alert.instanceName}`;
          const body =
            alert.type === 'disconnect'
              ? 'Abrí WhatsApp Concentrator para escanear el QR.'
              : 'La instancia volvió a estar conectada.';
          void showBrowserNotification(
            title,
            body,
            `alert-${alert.instanceName}`
          );
        }
      }
    );

    socket.on(
      'instance:connection',
      (payload: { instanceName: string; status: string }) => {
        if (payload.status === 'open') {
          void loadInstances(true);
        }
      }
    );

    return () => {
      socket.disconnect();
    };
  }, [auth?.authenticated, loadInstances]);

  // Reload chats whenever navMode or selectedInstance changes
  useEffect(() => {
    if (!auth?.authenticated) return;
    void loadChatsForCurrentView(navMode, selectedInstanceName);
  }, [auth?.authenticated, navMode, selectedInstanceName, loadChatsForCurrentView]);

  // Keyboard shortcuts Ctrl+1..9 to jump between instances
  useEffect(() => {
    if (!auth?.authenticated) return;
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        const target = instances[idx];
        if (target) {
          e.preventDefault();
          setNavMode('instance');
          setSelectedInstanceName(target.name);
          setActiveChat(null);
          setMessages([]);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [auth?.authenticated, instances]);

  async function handleSelectChat(chat: ChatSummary) {
    setActiveChat(chat);
    const loaded = await loadMessages(chat.instanceName, chat.remoteJid);
    const lastIncoming = [...loaded].reverse().find((m) => !m.fromMe);
    const lastTs = Math.max(
      chat.lastMessageTimestamp || 0,
      loaded[loaded.length - 1]?.timestamp || 0
    );

    if (chat.unreadCount > 0 || lastIncoming) {
      void api
        .markAsRead(chat.instanceName, chat.remoteJid, lastIncoming?.id, lastTs)
        .catch(() => {});
      if (chat.unreadCount > 0) {
        setChats((prev) =>
          prev.map((c) =>
            c.instanceName === chat.instanceName &&
            c.remoteJid === chat.remoteJid
              ? { ...c, unreadCount: 0 }
              : c
          )
        );
      }
    }
  }

  async function handleMarkAllAsRead(instanceName: string) {
    await api.markAllAsRead(instanceName);
    setChats((prev) =>
      prev.map((c) =>
        c.instanceName === instanceName ? { ...c, unreadCount: 0 } : c
      )
    );
  }

  function handleMessageSent(msg: ChatMessage) {
    setMessages((prev) =>
      prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
    );
    void loadChatsForCurrentView(navMode, selectedInstanceName);
  }

  async function handleRestartInstance(name: string) {
    await api.restartInstance(name);
    await loadInstances(true);
  }

  async function handleLogout() {
    await api.logout();
    setAuth({ authenticated: false, demoMode: auth?.demoMode ?? false });
    setInstances([]);
    setChats([]);
    setActiveChat(null);
    setMessages([]);
  }

  if (auth === null) {
    return (
      <div className="login-page">
        <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
          Cargando concentrador...
        </span>
      </div>
    );
  }

  if (!auth.authenticated) {
    return (
      <LoginScreen
        demoMode={auth.demoMode}
        onSuccess={(state) => setAuth(state)}
      />
    );
  }

  const currentInstance =
    instances.find((i) => i.name === selectedInstanceName) || null;
  const selectedChatKey = activeChat
    ? `${activeChat.instanceName}::${activeChat.remoteJid}`
    : null;

  return (
    <div className="app-shell">
      <InstanceRail
        instances={instances}
        navMode={navMode}
        selectedInstance={selectedInstanceName}
        totalUnread={health?.totalUnread ?? 0}
        offlineCount={health?.offlineCount ?? 0}
        theme={theme}
        onSelectDashboard={() => {
          setNavMode('dashboard');
          setActiveChat(null);
        }}
        onSelectUnified={() => {
          setNavMode('unified');
          setActiveChat(null);
        }}
        onSelectInstance={(name) => {
          setNavMode('instance');
          setSelectedInstanceName(name);
          setActiveChat(null);
          setMessages([]);
        }}
        onOpenNewInstance={() => setShowNewModal(true)}
        onOpenSettings={() => {
          setNavMode('settings');
          setActiveChat(null);
        }}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onLogout={() => void handleLogout()}
      />

      <div className="main-column">
        {health?.demoMode && (
          <div className="demo-banner">
            <span>
              <strong>Modo Demo activo</strong> — Estás viendo líneas y chats de
              ejemplo.
            </span>
            <button
              id="demo-banner-configure-btn"
              type="button"
              className="demo-banner-link"
              onClick={() => {
                setNavMode('settings');
                setActiveChat(null);
              }}
            >
              Configurar mi Evolution API →
            </button>
          </div>
        )}

        <main
          className={`workspace-body ${activeChat ? 'has-active-chat' : ''}`}
        >
          {navMode === 'settings' ? (
            <SettingsView
              onSettingsSaved={async () => {
                setActiveChat(null);
                setMessages([]);
                setChats([]);
                await loadInstances(true);
              }}
            />
          ) : navMode === 'dashboard' ? (
            <HealthDashboard
              instances={instances}
              health={health}
              refreshing={refreshingInstances}
              onRefresh={() => void loadInstances(true)}
              onSelectInstance={(name) => {
                setNavMode('instance');
                setSelectedInstanceName(name);
                setActiveChat(null);
              }}
              onOpenQr={(name) => setQrModalState({ instanceName: name })}
              onRestartInstance={handleRestartInstance}
              onOpenNewInstance={() => setShowNewModal(true)}
              onOpenNewChat={() => setShowNewChatModal(true)}
              onOpenUnified={() => {
                setNavMode('unified');
                setActiveChat(null);
              }}
            />
          ) : (
            <>
              {navMode === 'unified' ? (
                <UnifiedInbox
                  chats={chats}
                  instances={instances}
                  loading={loadingChats}
                  selectedChatKey={selectedChatKey}
                  onSelectChat={(c) => void handleSelectChat(c)}
                  onRefresh={() => loadChatsForCurrentView('unified', null)}
                  onOpenNewChat={() => setShowNewChatModal(true)}
                />
              ) : currentInstance ? (
                <ChatList
                  instance={currentInstance}
                  chats={chats}
                  loading={loadingChats}
                  selectedChatKey={selectedChatKey}
                  onSelectChat={(c) => void handleSelectChat(c)}
                  onRefresh={() =>
                    loadChatsForCurrentView('instance', currentInstance.name)
                  }
                  onOpenQr={(name) => setQrModalState({ instanceName: name })}
                  onRestart={handleRestartInstance}
                  onMarkAllRead={handleMarkAllAsRead}
                  onOpenNewChat={() => setShowNewChatModal(true)}
                />
              ) : (
                <div className="empty-state">
                  <p>Seleccioná una línea de WhatsApp en la barra lateral.</p>
                </div>
              )}

              {activeChat ? (
                <ChatView
                  chat={activeChat}
                  messages={messages}
                  loading={loadingMessages}
                  onBackMobile={() => setActiveChat(null)}
                  onRefreshMessages={() =>
                    loadMessages(
                      activeChat.instanceName,
                      activeChat.remoteJid
                    ).then(() => {})
                  }
                  onMessageSent={handleMessageSent}
                />
              ) : (
                <section className="chat-pane">
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <MessageSquare size={26} />
                    </div>
                    <h2>Seleccioná una conversación</h2>
                    <p>
                      Elegí un chat de la lista para revisar los mensajes
                      enviados por tus sistemas o responder manualmente al
                      cliente.
                    </p>
                  </div>
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {qrModalState && (
        <QrModal
          instanceName={qrModalState.instanceName}
          initialQr={qrModalState.initialQr}
          demoMode={Boolean(health?.demoMode)}
          onClose={() => setQrModalState(null)}
          onConnected={() => void loadInstances(true)}
        />
      )}

      {showNewModal && (
        <NewInstanceModal
          onClose={() => setShowNewModal(false)}
          onCreated={(instanceName, qr) => {
            setShowNewModal(false);
            setQrModalState({ instanceName, initialQr: qr });
            void loadInstances(true);
          }}
        />
      )}

      {showNewChatModal && (
        <NewChatModal
          instances={instances}
          defaultInstanceName={selectedInstanceName}
          onClose={() => setShowNewChatModal(false)}
          onChatOpened={(chat) => {
            setShowNewChatModal(false);
            setNavMode('instance');
            setSelectedInstanceName(chat.instanceName);
            void loadChatsForCurrentView('instance', chat.instanceName);
            void handleSelectChat(chat);
          }}
        />
      )}
    </div>
  );
}
export default App;
