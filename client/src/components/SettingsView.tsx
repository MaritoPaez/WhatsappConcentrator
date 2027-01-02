import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  ListChecks,
  Plug,
  Save,
  Send,
  Server,
  Shield,
  Webhook,
} from 'lucide-react';
import { api } from '../api';
import type {
  InstanceSummary,
  PublicSettings,
  TestConnectionResult,
} from '../types';
import { statusLabel } from '../utils/format';
import {
  getNotificationPrefs,
  requestNotificationPermission,
  saveNotificationPrefs,
  showBrowserNotification,
  type NotificationPrefs,
} from '../utils/notifications';

interface SettingsViewProps {
  onSettingsSaved: () => Promise<void>;
}

export function SettingsView({ onSettingsSaved }: SettingsViewProps) {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [allInstances, setAllInstances] = useState<InstanceSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [demoMode, setDemoMode] = useState(true);
  const [evolutionApiUrl, setEvolutionApiUrl] = useState('');
  const [evolutionApiKey, setEvolutionApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [pollIntervalSec, setPollIntervalSec] = useState(10);
  const [webhookSecret, setWebhookSecret] = useState('');
  const [hiddenInstances, setHiddenInstances] = useState<string[]>([]);

  const [authUsername, setAuthUsername] = useState('admin');
  const [authPassword, setAuthPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [showTelegramToken, setShowTelegramToken] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [alertOnDisconnect, setAlertOnDisconnect] = useState(true);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [telegramResult, setTelegramResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() =>
    getNotificationPrefs()
  );
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);

  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  useEffect(() => {
    void api
      .getSettings()
      .then(({ settings: s, allInstances: list }) => {
        setSettings(s);
        setAllInstances(list || []);
        setDemoMode(s.demoMode);
        setEvolutionApiUrl(s.evolutionApiUrl);
        setPollIntervalSec(Math.round(s.pollIntervalMs / 1000));
        setWebhookSecret(s.webhookSecret);
        setAuthUsername(s.authUsername);
        setHiddenInstances(s.hiddenInstances || []);
        setTelegramChatId(s.telegramChatId || '');
        setAlertOnDisconnect(s.alertOnDisconnect !== false);
      })
      .catch((err) => {
        setSaveError(
          err instanceof Error ? err.message : 'Error cargando configuración'
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const webhookUrl = `${window.location.origin}/api/webhooks/evolution${
    webhookSecret.trim()
      ? `?secret=${encodeURIComponent(webhookSecret.trim())}`
      : ''
  }`;

  function toggleInstanceVisibility(name: string) {
    setHiddenInstances((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  }

  function showAllInstances() {
    setHiddenInstances([]);
  }

  function showOnlyOnlineInstances() {
    setHiddenInstances(
      allInstances.filter((i) => i.status !== 'open').map((i) => i.name)
    );
  }

  function moveInstance(fromIndex: number, toIndex: number) {
    if (
      fromIndex === toIndex ||
      toIndex < 0 ||
      toIndex >= allInstances.length
    ) {
      return;
    }
    setAllInstances((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }

  async function handleEnableBrowserNotifications() {
    const perm = await requestNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      const next: NotificationPrefs = { ...notifPrefs, enabled: true };
      setNotifPrefs(next);
      saveNotificationPrefs(next);
      await showBrowserNotification(
        'WhatsApp Concentrator',
        '¡Notificaciones activadas en este dispositivo!'
      );
    }
  }

  function updateNotifPrefs(patch: Partial<NotificationPrefs>) {
    const next = { ...notifPrefs, ...patch };
    setNotifPrefs(next);
    saveNotificationPrefs(next);
  }

  async function handleTestTelegram() {
    setTestingTelegram(true);
    setTelegramResult(null);
    try {
      await api.testTelegram(
        telegramBotToken.trim() || undefined,
        telegramChatId.trim() || undefined
      );
      setTelegramResult({
        ok: true,
        message: '¡Mensaje de prueba enviado a tu Telegram!',
      });
    } catch (err) {
      setTelegramResult({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Error enviando prueba a Telegram',
      });
    } finally {
      setTestingTelegram(false);
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    setSaveError(null);
    try {
      const res = await api.testConnection(
        evolutionApiUrl.trim(),
        evolutionApiKey.trim() || undefined
      );
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo conectar con Evolution API v2',
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    try {
      const { settings: updated, allInstances: refreshedList } =
        await api.saveSettings({
          demoMode,
          evolutionApiUrl: evolutionApiUrl.trim(),
          evolutionApiKey: evolutionApiKey.trim() || undefined,
          pollIntervalMs: Math.max(4, pollIntervalSec) * 1000,
          webhookSecret: webhookSecret.trim(),
          authUsername: authUsername.trim(),
          authPassword: authPassword || undefined,
          hiddenInstances,
          instanceOrder: allInstances.map((i) => i.name),
          telegramBotToken: telegramBotToken.trim() || undefined,
          telegramChatId: telegramChatId.trim(),
          alertOnDisconnect,
        });

      setSettings(updated);
      setAllInstances(refreshedList || []);
      setDemoMode(updated.demoMode);
      setHiddenInstances(updated.hiddenInstances || []);
      setEvolutionApiKey('');
      setAuthPassword('');
      setTelegramBotToken('');
      await onSettingsSaved();
      setSaveMessage(
        updated.demoMode
          ? 'Configuración guardada. Modo Demo activo.'
          : 'Configuración guardada y sincronizada con tu Evolution API v2.'
      );
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Error al guardar la configuración'
      );
    } finally {
      setSaving(false);
    }
  }

  function handleCopyWebhook() {
    void navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 1800);
  }

  if (loading) {
    return (
      <section className="dashboard-scroll">
        <div className="empty-state">
          <p>Cargando configuración...</p>
        </div>
      </section>
    );
  }

  const visibleCount = allInstances.filter(
    (i) => !hiddenInstances.includes(i.name)
  ).length;

  return (
    <section className="dashboard-scroll">
      <form className="settings-container" onSubmit={handleSave}>
        <header className="dashboard-header">
          <div>
            <h1>Configuración del Concentrador</h1>
            <p>
              Configurá tu servidor de Evolution API v2, elegí qué instancias
              mostrar y administrá tus credenciales desde acá.
            </p>
          </div>
          <button
            id="settings-save-btn"
            type="submit"
            className="btn btn-primary"
            disabled={saving}
          >
            <Save size={15} />
            {saving ? 'Guardando...' : 'Guardar y aplicar'}
          </button>
        </header>

        {settings?.usingDefaultPassword && (
          <div className="warning-banner">
            <AlertTriangle size={17} style={{ flexShrink: 0 }} />
            <span>
              Todavía estás usando la contraseña por defecto (
              <code>admin</code> / <code>changeme123</code>). Si vas a exponer
              este panel en internet, cambiala más abajo en la sección{' '}
              <strong>Acceso al Panel</strong>.
            </span>
          </div>
        )}

        {saveMessage && (
          <div className="success-box">
            <CheckCircle2 size={16} />
            <span>{saveMessage}</span>
          </div>
        )}

        {saveError && <div className="error-box">{saveError}</div>}

        {/* Card 1: Evolution API Connection */}
        <article className="settings-card">
          <div className="settings-card-header">
            <Server size={18} color="var(--accent-text)" />
            <div>
              <h2>Conexión a Evolution API v2</h2>
              <p>
                Usá la <strong>Global API Key</strong> (
                <code>AUTHENTICATION_API_KEY</code>) para ver todas tus
                instancias.
              </p>
            </div>
          </div>

          <div className="mode-toggle-row">
            <button
              id="mode-evolution-btn"
              type="button"
              className={`mode-option ${!demoMode ? 'active' : ''}`}
              onClick={() => setDemoMode(false)}
            >
              <strong>Evolution API v2</strong>
              <span>Conectar a tu servidor real</span>
            </button>
            <button
              id="mode-demo-btn"
              type="button"
              className={`mode-option ${demoMode ? 'active' : ''}`}
              onClick={() => setDemoMode(true)}
            >
              <strong>Modo Demo</strong>
              <span>Datos de ejemplo interactivos</span>
            </button>
          </div>

          {!demoMode && (
            <>
              <div className="settings-grid-2">
                <div className="form-field">
                  <label htmlFor="settings-evo-url">
                    URL de Evolution API v2
                  </label>
                  <input
                    id="settings-evo-url"
                    className="text-input"
                    type="url"
                    placeholder="https://evolution.tudominio.com"
                    value={evolutionApiUrl}
                    onChange={(e) => setEvolutionApiUrl(e.target.value)}
                    required={!demoMode}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="settings-evo-key">
                    Global API Key{' '}
                    {settings?.hasEvolutionApiKey && (
                      <span className="saved-pill">Guardada</span>
                    )}
                  </label>
                  <div className="input-with-action">
                    <input
                      id="settings-evo-key"
                      className="text-input"
                      type={showApiKey ? 'text' : 'password'}
                      placeholder={
                        settings?.hasEvolutionApiKey
                          ? 'Dejá vacío para mantener la actual'
                          : 'Pegá tu AUTHENTICATION_API_KEY'
                      }
                      value={evolutionApiKey}
                      onChange={(e) => setEvolutionApiKey(e.target.value)}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setShowApiKey((v) => !v)}
                      title={showApiKey ? 'Ocultar' : 'Mostrar'}
                    >
                      {showApiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="settings-inline-actions">
                <button
                  id="settings-test-btn"
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleTestConnection()}
                  disabled={testing || !evolutionApiUrl.trim()}
                >
                  <Plug size={15} />
                  {testing ? 'Probando conexión...' : 'Probar conexión'}
                </button>

                <div className="poll-inline">
                  <label htmlFor="settings-poll-sec">
                    Sincronizar cada (seg):
                  </label>
                  <input
                    id="settings-poll-sec"
                    className="text-input"
                    type="number"
                    min={4}
                    max={300}
                    value={pollIntervalSec}
                    onChange={(e) => setPollIntervalSec(Number(e.target.value))}
                    style={{ width: 84, height: 36 }}
                  />
                </div>
              </div>

              {testResult && (
                <div className={testResult.ok ? 'success-box' : 'error-box'}>
                  {testResult.ok ? (
                    <>
                      <CheckCircle2 size={16} />
                      <span>
                        ¡Conexión exitosa! Se detectaron{' '}
                        <strong>{testResult.instancesCount}</strong> instancia(s) (
                        {testResult.onlineCount} conectada/s)
                        {testResult.instanceNames &&
                        testResult.instanceNames.length > 0
                          ? `: ${testResult.instanceNames.join(', ')}`
                          : '.'}
                      </span>
                    </>
                  ) : (
                    <span>{testResult.error}</span>
                  )}
                </div>
              )}
            </>
          )}
        </article>

        {/* Card 2: Visible Instances & Ordering */}
        {allInstances.length > 0 && (
          <article className="settings-card">
            <div className="settings-card-header">
              <ListChecks size={18} color="var(--accent-text)" />
              <div>
                <h2>Instancias visibles y orden</h2>
                <p>
                  Destildá las líneas que no quieras ver y arrastralas (o usá
                  las flechas) para elegir el orden en la barra lateral y los
                  atajos <code>Ctrl+1..9</code>.
                </p>
              </div>
            </div>

            <div className="visibility-toolbar">
              <span>
                Mostrando <strong>{visibleCount}</strong> de{' '}
                <strong>{allInstances.length}</strong> instancias detectadas
              </span>
              <div className="filter-pills">
                <button
                  type="button"
                  className="pill-btn"
                  onClick={showAllInstances}
                >
                  Mostrar todas
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={showOnlyOnlineInstances}
                >
                  Solo conectadas
                </button>
              </div>
            </div>

            <div className="visibility-list">
              {allInstances.map((inst, idx) => {
                const isVisible = !hiddenInstances.includes(inst.name);
                const isDragging = draggingIdx === idx;
                const isDragOver =
                  dragOverIdx === idx && draggingIdx !== null && draggingIdx !== idx;
                return (
                  <div
                    key={inst.name}
                    className={`visibility-item ${!isVisible ? 'hidden-item' : ''} ${isDragging ? 'dragging' : ''} ${isDragOver ? 'drag-over' : ''}`}
                    draggable
                    onDragStart={() => setDraggingIdx(idx)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverIdx !== idx) setDragOverIdx(idx);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggingIdx !== null) {
                        moveInstance(draggingIdx, idx);
                      }
                      setDraggingIdx(null);
                      setDragOverIdx(null);
                    }}
                    onDragEnd={() => {
                      setDraggingIdx(null);
                      setDragOverIdx(null);
                    }}
                  >
                    <span
                      className="drag-handle"
                      title="Arrastrá para reordenar"
                    >
                      <GripVertical size={16} />
                    </span>

                    <label className="visibility-check-label">
                      <input
                        type="checkbox"
                        checked={isVisible}
                        onChange={() => toggleInstanceVisibility(inst.name)}
                      />
                      <div className="visibility-item-info">
                        <div className="visibility-item-name">{inst.name}</div>
                        <div className="visibility-item-sub">
                          <span
                            className="status-dot-inline"
                            style={{
                              color:
                                inst.status === 'open'
                                  ? 'var(--status-online)'
                                  : inst.status === 'connecting'
                                    ? 'var(--status-connecting)'
                                    : 'var(--status-offline)',
                            }}
                          />
                          <span>{statusLabel(inst.status)}</span>
                          {inst.phoneNumber && <span>· {inst.phoneNumber}</span>}
                        </div>
                      </div>
                    </label>

                    <div className="visibility-order-btns">
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={idx === 0}
                        onClick={() => moveInstance(idx, idx - 1)}
                        title="Subir"
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={idx === allInstances.length - 1}
                        onClick={() => moveInstance(idx, idx + 1)}
                        title="Bajar"
                      >
                        <ChevronDown size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        )}

        {/* Card 3: Alerts & Notifications */}
        <article className="settings-card">
          <div className="settings-card-header">
            <Bell size={18} color="var(--accent-text)" />
            <div>
              <h2>Alertas y Notificaciones</h2>
              <p>
                Recibí avisos en este dispositivo cuando entra un mensaje o se
                cae una línea, y opcionalmente alertas por Telegram desde el
                servidor aunque tengas la app cerrada.
              </p>
            </div>
          </div>

          <div className="form-field">
            <label>Notificaciones en este dispositivo (Navegador / PWA)</label>
            <div className="settings-inline-actions">
              {notifPermission !== 'granted' ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleEnableBrowserNotifications()}
                  disabled={notifPermission === 'unsupported'}
                >
                  <Bell size={15} />
                  {notifPermission === 'denied'
                    ? 'Permiso bloqueado en el navegador'
                    : notifPermission === 'unsupported'
                      ? 'No soportado en este navegador'
                      : 'Activar notificaciones en este dispositivo'}
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={notifPrefs.enabled}
                      onChange={(e) =>
                        updateNotifPrefs({ enabled: e.target.checked })
                      }
                    />
                    <span>Activas</span>
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={notifPrefs.onDisconnect}
                      disabled={!notifPrefs.enabled}
                      onChange={(e) =>
                        updateNotifPrefs({ onDisconnect: e.target.checked })
                      }
                    />
                    <span>Caída de líneas</span>
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={notifPrefs.onMessage}
                      disabled={!notifPrefs.enabled}
                      onChange={(e) =>
                        updateNotifPrefs({ onMessage: e.target.checked })
                      }
                    />
                    <span>Mensajes nuevos</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      void showBrowserNotification(
                        'WhatsApp Concentrator',
                        'Notificación de prueba funcionando correctamente.'
                      )
                    }
                  >
                    Probar
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="rail-divider" style={{ width: '100%' }} />

          <div className="form-field">
            <label>Alertas por Telegram (servidor 24/7, opcional)</label>
            <label className="check-row" style={{ marginBottom: 6 }}>
              <input
                type="checkbox"
                checked={alertOnDisconnect}
                onChange={(e) => setAlertOnDisconnect(e.target.checked)}
              />
              <span>
                Avisarme por Telegram si alguna línea visible se desconecta o
                reconecta
              </span>
            </label>

            <div className="settings-grid-2">
              <div className="form-field">
                <label htmlFor="settings-tg-token">
                  Bot Token (@BotFather){' '}
                  {settings?.hasTelegramBotToken && (
                    <span className="saved-pill">Guardado</span>
                  )}
                </label>
                <div className="input-with-action">
                  <input
                    id="settings-tg-token"
                    className="text-input"
                    type={showTelegramToken ? 'text' : 'password'}
                    placeholder={
                      settings?.hasTelegramBotToken
                        ? 'Dejá vacío para mantener el actual'
                        : '123456:ABC-DEF...'
                    }
                    value={telegramBotToken}
                    onChange={(e) => setTelegramBotToken(e.target.value)}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setShowTelegramToken((v) => !v)}
                    title={showTelegramToken ? 'Ocultar' : 'Mostrar'}
                  >
                    {showTelegramToken ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="settings-tg-chat">Chat ID de Telegram</label>
                <input
                  id="settings-tg-chat"
                  className="text-input"
                  type="text"
                  placeholder="Ej: 123456789"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                />
              </div>
            </div>

            <div style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleTestTelegram()}
                disabled={
                  testingTelegram ||
                  (!telegramChatId.trim() && !settings?.telegramChatId)
                }
              >
                <Send size={14} />
                {testingTelegram
                  ? 'Enviando prueba...'
                  : 'Probar alerta Telegram'}
              </button>
            </div>

            {telegramResult && (
              <div
                className={telegramResult.ok ? 'success-box' : 'error-box'}
                style={{ marginTop: 8 }}
              >
                <span>{telegramResult.message}</span>
              </div>
            )}
          </div>
        </article>

        {/* Card 4: Webhook / Real-Time */}
        <article className="settings-card">
          <div className="settings-card-header">
            <Webhook size={18} color="var(--accent-text)" />
            <div>
              <h2>Webhook en Tiempo Real (Opcional)</h2>
              <p>
                Apuntá el Global Webhook de tu Evolution API v2 a esta URL para
                recibir mensajes y estados al instante.
              </p>
            </div>
          </div>

          <div className="form-field">
            <label>URL de Webhook de este Concentrador</label>
            <div className="code-copy-row">
              <input
                type="text"
                className="text-input"
                value={webhookUrl}
                readOnly
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleCopyWebhook}
              >
                {copiedWebhook ? <Check size={15} /> : <Copy size={15} />}
                {copiedWebhook ? 'Copiada' : 'Copiar'}
              </button>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="settings-webhook-secret">
              Webhook Secret (opcional)
            </label>
            <input
              id="settings-webhook-secret"
              className="text-input"
              type="text"
              placeholder="Ej: mi-token-webhook-secreto"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
            />
          </div>
        </article>

        {/* Card 4: Panel Auth */}
        <article className="settings-card">
          <div className="settings-card-header">
            <Shield size={18} color="var(--accent-text)" />
            <div>
              <h2>Acceso al Panel</h2>
              <p>
                Credenciales para iniciar sesión en este concentrador web desde
                PC o celular.
              </p>
            </div>
          </div>

          <div className="settings-grid-2">
            <div className="form-field">
              <label htmlFor="settings-auth-user">Usuario</label>
              <input
                id="settings-auth-user"
                className="text-input"
                type="text"
                value={authUsername}
                onChange={(e) => setAuthUsername(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="settings-auth-pass">Nueva contraseña</label>
              <div className="input-with-action">
                <input
                  id="settings-auth-pass"
                  className="text-input"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Dejá vacío para mantener la actual"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  title={showPassword ? 'Ocultar' : 'Mostrar'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>
        </article>
      </form>
    </section>
  );
}
