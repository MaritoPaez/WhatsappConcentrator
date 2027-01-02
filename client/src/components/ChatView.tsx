import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  RefreshCw,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import { api } from '../api';
import type { ChatMessage, ChatSummary } from '../types';
import {
  formatDateHeader,
  getAvatarColor,
  getInitials,
} from '../utils/format';
import { PullToRefresh } from './PullToRefresh';

interface ChatViewProps {
  chat: ChatSummary;
  messages: ChatMessage[];
  loading: boolean;
  onBackMobile: () => void;
  onRefreshMessages: () => Promise<void> | void;
  onMessageSent: (msg: ChatMessage) => void;
}

function MediaAttachment({
  msg,
}: {
  msg: ChatMessage;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(msg.mediaUrl || null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function loadMedia() {
    setLoading(true);
    setFailed(false);
    try {
      const res = await api.getMedia(msg.instanceName, msg.id);
      const url = res.base64.startsWith('data:')
        ? res.base64
        : `data:${res.mimetype};base64,${res.base64}`;
      setDataUrl(url);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  if (dataUrl) {
    if (msg.type === 'image' || msg.type === 'sticker') {
      return (
        <div className="msg-media-box">
          <img
            src={dataUrl}
            alt={msg.text || 'Imagen adjunta'}
            className="msg-media-img"
          />
        </div>
      );
    }
    if (msg.type === 'audio') {
      return (
        <div className="msg-media-box">
          <audio controls src={dataUrl} style={{ maxWidth: '100%' }} />
        </div>
      );
    }
    if (msg.type === 'video') {
      return (
        <div className="msg-media-box">
          <video
            controls
            src={dataUrl}
            style={{ maxWidth: '100%', maxHeight: 280, borderRadius: 8 }}
          />
        </div>
      );
    }
    return (
      <div className="msg-media-box">
        <a
          href={dataUrl}
          download={msg.mediaFileName || 'documento'}
          className="msg-media-btn"
          style={{ textDecoration: 'none' }}
        >
          <Download size={15} />
          <span>{msg.mediaFileName || 'Descargar archivo'}</span>
        </a>
      </div>
    );
  }

  return (
    <div className="msg-media-box">
      <button
        type="button"
        className="msg-media-btn"
        onClick={loadMedia}
        disabled={loading}
      >
        {msg.type === 'image' && <ImageIcon size={15} />}
        {msg.type === 'audio' && <Volume2 size={15} />}
        {(msg.type === 'document' || msg.type === 'video' || msg.type === 'sticker') && (
          <FileText size={15} />
        )}
        <span>
          {loading
            ? 'Cargando...'
            : failed
              ? 'No disponible · Reintentar'
              : msg.type === 'image'
                ? 'Ver imagen'
                : msg.type === 'audio'
                  ? 'Reproducir audio'
                  : msg.mediaFileName || `Cargar ${msg.type}`}
        </span>
      </button>
    </div>
  );
}

export function ChatView({
  chat,
  messages,
  loading,
  onBackMobile,
  onRefreshMessages,
  onMessageSent,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, chat.remoteJid, chat.instanceName]);

  async function handleSendText() {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      const { message } = await api.sendText(
        chat.instanceName,
        chat.remoteJid,
        text
      );
      setDraft('');
      onMessageSent(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar mensaje');
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendText();
    }
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSending(true);
    setError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
        reader.readAsDataURL(file);
      });

      const mediatype: 'image' | 'video' | 'document' = file.type.startsWith(
        'image/'
      )
        ? 'image'
        : file.type.startsWith('video/')
          ? 'video'
          : 'document';

      const { message } = await api.sendMedia(chat.instanceName, chat.remoteJid, {
        mediatype,
        mimetype: file.type || 'application/octet-stream',
        media: base64,
        caption: draft.trim() || undefined,
        fileName: file.name,
      });
      setDraft('');
      onMessageSent(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar archivo');
    } finally {
      setSending(false);
    }
  }

  async function toggleRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Tu navegador no permite grabar audio en este contexto.');
      return;
    }

    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (blob.size === 0) return;

        setSending(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const result = String(reader.result || '');
              const idx = result.indexOf(',');
              resolve(idx >= 0 ? result.slice(idx + 1) : result);
            };
            reader.onerror = () => reject(new Error('Error procesando audio'));
            reader.readAsDataURL(blob);
          });
          const { message } = await api.sendAudio(
            chat.instanceName,
            chat.remoteJid,
            base64
          );
          onMessageSent(message);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Error al enviar audio');
        } finally {
          setSending(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('No se pudo acceder al micrófono.');
    }
  }

  let lastDateLabel = '';

  return (
    <section className="chat-pane">
      <header className="chat-header">
        <div className="chat-header-left">
          <button
            type="button"
            className="icon-btn mobile-back-btn"
            onClick={onBackMobile}
            title="Volver a chats"
          >
            <ArrowLeft size={18} />
          </button>

          <div
            className="avatar-circle sm"
            style={{ backgroundColor: getAvatarColor(chat.remoteJid) }}
          >
            {chat.profilePicUrl ? (
              <img src={chat.profilePicUrl} alt={chat.name} />
            ) : (
              getInitials(chat.name)
            )}
          </div>

          <div className="chat-header-info">
            <div className="chat-header-name">{chat.name}</div>
            <div className="chat-header-meta">
              {chat.phoneNumber && <span>{chat.phoneNumber}</span>}
              <span className="line-chip">Línea: {chat.instanceName}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onRefreshMessages}
          disabled={loading}
          title="Recargar mensajes"
        >
          <RefreshCw size={16} />
        </button>
      </header>

      <PullToRefresh onRefresh={onRefreshMessages} className="messages-scroll">
        {loading && messages.length === 0 ? (
          <div className="empty-state">
            <p>Cargando conversación...</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="empty-state">
            <p>Todavía no hay mensajes registrados en este chat.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const dateLabel = formatDateHeader(msg.timestamp);
            const showDate = dateLabel !== lastDateLabel;
            lastDateLabel = dateLabel;

            const timeStr = new Date(msg.timestamp).toLocaleTimeString('es-AR', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            });

            return (
              <div key={msg.id} style={{ display: 'flex', flexDirection: 'column' }}>
                {showDate && <div className="date-separator">{dateLabel}</div>}
                <div className={`msg-row ${msg.fromMe ? 'out' : 'in'}`}>
                  <div className="msg-bubble">
                    {!msg.fromMe && chat.isGroup && msg.pushName && (
                      <div className="msg-sender">{msg.pushName}</div>
                    )}

                    {msg.hasMedia && <MediaAttachment msg={msg} />}

                    {msg.text && <p className="msg-text">{msg.text}</p>}

                    <div className="msg-meta">
                      <span>{timeStr}</span>
                      {msg.fromMe &&
                        (msg.status === 'READ' ? (
                          <CheckCheck size={13} color="#38bdf8" />
                        ) : msg.status === 'DELIVERY_ACK' ? (
                          <CheckCheck size={13} />
                        ) : (
                          <Check size={13} />
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </PullToRefresh>

      {error && (
        <div style={{ padding: '0 16px 8px' }}>
          <div className="error-box">{error}</div>
        </div>
      )}

      <footer className="composer-bar">
        <input
          ref={fileInputRef}
          type="file"
          style={{ display: 'none' }}
          onChange={handleFileSelect}
        />

        <button
          type="button"
          className="icon-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending}
          title="Adjuntar imagen, video o documento"
        >
          <Paperclip size={19} />
        </button>

        <div className="composer-input-wrap">
          <textarea
            id="chat-message-input"
            className="composer-textarea"
            rows={1}
            placeholder={`Responder desde ${chat.instanceName}...`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending || recording}
          />
        </div>

        {draft.trim() ? (
          <button
            id="chat-send-btn"
            type="button"
            className="send-btn"
            onClick={() => void handleSendText()}
            disabled={sending}
            title="Enviar mensaje (Enter)"
          >
            <Send size={17} />
          </button>
        ) : (
          <button
            type="button"
            className={`send-btn ${recording ? 'recording' : ''}`}
            onClick={() => void toggleRecording()}
            disabled={sending}
            title={recording ? 'Detener y enviar audio' : 'Grabar nota de voz'}
          >
            {recording ? <Square size={15} /> : <Mic size={18} />}
          </button>
        )}
      </footer>
    </section>
  );
}
