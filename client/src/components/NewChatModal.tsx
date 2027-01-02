import { useState, type FormEvent } from 'react';
import { MessageSquarePlus, Send, X } from 'lucide-react';
import { api } from '../api';
import type { ChatSummary, InstanceSummary } from '../types';

interface NewChatModalProps {
  instances: InstanceSummary[];
  defaultInstanceName?: string | null;
  onClose: () => void;
  onChatOpened: (chat: ChatSummary) => void;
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
  const [phone, setPhone] = useState('');
  const [initialMessage, setInitialMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const digits = phone.replace(/\D/g, '');
    if (!instanceName) {
      setError('Seleccioná una línea conectada.');
      return;
    }
    if (digits.length < 8) {
      setError(
        'Ingresá un número válido con código de país (ej: 5491144556677).'
      );
      return;
    }

    const remoteJid = `${digits}@s.whatsapp.net`;
    const formattedPhone = `+${digits}`;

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
              <label htmlFor="new-chat-phone">
                Número de WhatsApp (con código de país)
              </label>
              <input
                id="new-chat-phone"
                className="text-input"
                type="tel"
                placeholder="Ej: 5491144556677"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoFocus
                required
              />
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
