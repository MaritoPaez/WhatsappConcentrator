import { useState, type FormEvent } from 'react';
import { MessageSquarePlus, Send, X } from 'lucide-react';
import { api } from '../api';
import type { ChatSummary, InstanceSummary } from '../types';

const PREFIX_STORAGE_KEY = 'wac_default_phone_prefix';

interface NewChatModalProps {
  instances: InstanceSummary[];
  defaultInstanceName?: string | null;
  onClose: () => void;
  onChatOpened: (chat: ChatSummary) => void;
}

function buildFinalDigits(rawPrefix: string, rawPhone: string): string {
  const trimmed = rawPhone.trim();
  const phoneDigits = trimmed.replace(/\D/g, '');
  if (!phoneDigits) return '';

  // If user explicitly entered '+' (international format), trust their full number
  if (trimmed.startsWith('+')) {
    return phoneDigits;
  }

  const prefix = rawPrefix.replace(/\D/g, '');
  if (!prefix) return phoneDigits;

  // Don't duplicate prefix if user already typed it (e.g., 5491168687206)
  if (phoneDigits.startsWith(prefix) && phoneDigits.length >= prefix.length + 7) {
    return phoneDigits;
  }

  // Handle common Argentine formats like 011... or 5411... when prefix is 549
  if (prefix === '549') {
    if (phoneDigits.startsWith('54') && !phoneDigits.startsWith('549') && phoneDigits.length >= 12) {
      return `549${phoneDigits.slice(2)}`;
    }
    const withoutLeadingZero = phoneDigits.replace(/^0+/, '');
    return `${prefix}${withoutLeadingZero}`;
  }

  return `${prefix}${phoneDigits.replace(/^0+/, '')}`;
}

export function NewChatModal({
  instances,
  defaultInstanceName,
  onClose,
  onChatOpened,
}: NewChatModalProps) {
  const onlineInstances = instances.filter((i) => i.status === 'open');
  const [instanceName, setInstanceName] = useState(
    (defaultInstanceName &&
      onlineInstances.some((i) => i.name === defaultInstanceName) &&
      defaultInstanceName) ||
      onlineInstances[0]?.name ||
      ''
  );
  const [prefix, setPrefix] = useState<string>(
    () => localStorage.getItem(PREFIX_STORAGE_KEY) || '549'
  );
  const [phone, setPhone] = useState('');
  const [initialMessage, setInitialMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finalDigits = buildFinalDigits(prefix, phone);

  function handlePrefixChange(val: string) {
    const clean = val.replace(/\D/g, '').slice(0, 5);
    setPrefix(clean);
    localStorage.setItem(PREFIX_STORAGE_KEY, clean);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!instanceName) {
      setError('Seleccioná una línea conectada.');
      return;
    }
    if (finalDigits.length < 10) {
      setError(
        'Ingresá un número válido (ej: 1168687206 con prefijo 549, o +5491168687206).'
      );
      return;
    }

    const remoteJid = `${finalDigits}@s.whatsapp.net`;
    const formattedPhone = `+${finalDigits}`;

    setLoading(true);
    try {
      const trimmedMsg = initialMessage.trim();
      if (trimmedMsg) {
        await api.sendText(instanceName, remoteJid, trimmedMsg);
      }

      onChatOpened({
        instanceName,
        remoteJid,
        name: formattedPhone,
        phoneNumber: formattedPhone,
        profilePicUrl: null,
        isGroup: false,
        unreadCount: 0,
        lastMessageText: trimmedMsg,
        lastMessageFromMe: Boolean(trimmedMsg),
        lastMessageTimestamp: Date.now(),
        lastMessageType: 'text',
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo iniciar el chat'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <h2>Iniciar chat nuevo</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {onlineInstances.length === 0 ? (
          <div className="error-box">
            No tenés ninguna línea conectada en este momento.
          </div>
        ) : (
          <>
            {error && <div className="error-box">{error}</div>}

            <div className="form-field">
              <label htmlFor="new-chat-instance">Enviar desde la línea</label>
              <select
                id="new-chat-instance"
                className="text-input"
                value={instanceName}
                onChange={(e) => setInstanceName(e.target.value)}
                required
              >
                {onlineInstances.map((inst) => (
                  <option key={inst.name} value={inst.name}>
                    {inst.name}
                    {inst.phoneNumber ? ` (${inst.phoneNumber})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="new-chat-phone">Número de WhatsApp</label>
              <div style={{ display: 'flex', gap: 8, width: '100%', minWidth: 0 }}>
                <input
                  id="new-chat-prefix"
                  className="text-input"
                  type="tel"
                  value={prefix}
                  onChange={(e) => handlePrefixChange(e.target.value)}
                  placeholder="549"
                  title="Prefijo de país (editable, se recuerda automáticamente)"
                  style={{
                    width: 72,
                    flexShrink: 0,
                    textAlign: 'center',
                    fontWeight: 600,
                  }}
                />
                <input
                  id="new-chat-phone"
                  className="text-input"
                  type="tel"
                  placeholder="Ej: 1168687206"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoFocus
                  required
                  style={{ flex: 1, minWidth: 0, width: '100%' }}
                />
              </div>
              {finalDigits && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Número final: <strong>+{finalDigits}</strong>
                </div>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="new-chat-message">
                Primer mensaje (opcional)
              </label>
              <textarea
                id="new-chat-message"
                className="text-input"
                rows={3}
                placeholder="Escribí un mensaje para enviarlo ahora, o dejalo vacío para abrir el chat..."
                value={initialMessage}
                onChange={(e) => setInitialMessage(e.target.value)}
                style={{ height: 'auto', padding: '10px 12px', resize: 'vertical' }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Cancelar
              </button>
              <button
                id="new-chat-submit-btn"
                type="submit"
                className="btn btn-primary"
                disabled={loading}
              >
                {initialMessage.trim() ? (
                  <>
                    <Send size={15} />
                    {loading ? 'Enviando...' : 'Enviar y abrir'}
                  </>
                ) : (
                  <>
                    <MessageSquarePlus size={15} />
                    Abrir chat
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
