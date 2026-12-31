import { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, Smartphone, X } from 'lucide-react';
import { api } from '../api';
import type { QrCodePayload } from '../types';

interface QrModalProps {
  instanceName: string;
  initialQr?: QrCodePayload | null;
  demoMode: boolean;
  onClose: () => void;
  onConnected: () => void;
}

export function QrModal({
  instanceName,
  initialQr,
  demoMode,
  onClose,
  onConnected,
}: QrModalProps) {
  const [qr, setQr] = useState<QrCodePayload | null>(initialQr || null);
  const [loading, setLoading] = useState(!initialQr);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(initialQr?.status === 'open');

  async function fetchQr() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.connectInstance(instanceName);
      setQr(res.qr);
      if (res.qr.status === 'open') {
        setConnected(true);
        onConnected();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo obtener el QR');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!initialQr) {
      void fetchQr();
    }
    const timer = setInterval(() => {
      if (!connected) {
        void fetchQr();
      }
    }, 18000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instanceName, connected]);

  async function handleSimulateScan() {
    setLoading(true);
    try {
      await api.simulateDemoConnect(instanceName);
      setConnected(true);
      onConnected();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error simulando conexión');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Vincular {instanceName}</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {connected ? (
          <div className="empty-state" style={{ padding: '20px 10px' }}>
            <CheckCircle2 size={46} color="var(--status-online)" />
            <h3>¡Línea conectada!</h3>
            <p>La instancia {instanceName} ya está activa y sincronizando chats.</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Ir al concentrador
            </button>
          </div>
        ) : (
          <>
            <div className="info-hint">
              Abrí <strong>WhatsApp</strong> en el celular →{' '}
              <strong>Dispositivos vinculados</strong> →{' '}
              <strong>Vincular un dispositivo</strong> y escaneá este QR.
            </div>

            {error && <div className="error-box">{error}</div>}

            <div className="qr-frame">
              {loading && !qr?.base64 ? (
                <span style={{ color: '#334155', fontSize: 13 }}>
                  Generando código QR...
                </span>
              ) : qr?.base64 ? (
                <img src={qr.base64} alt={`Código QR de ${instanceName}`} />
              ) : (
                <span style={{ color: '#334155', fontSize: 13 }}>
                  Esperando QR de Evolution API...
                </span>
              )}
            </div>

            {qr?.pairingCode && (
              <div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    marginBottom: 6,
                    textAlign: 'center',
                  }}
                >
                  O vinculá con código de emparejamiento:
                </div>
                <div className="pairing-code-box">{qr.pairingCode}</div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-flex"
                onClick={() => void fetchQr()}
                disabled={loading}
              >
                <RefreshCw size={15} />
                Refrescar QR
              </button>

              {demoMode && (
                <button
                  id="demo-simulate-scan-btn"
                  type="button"
                  className="btn btn-primary btn-flex"
                  onClick={() => void handleSimulateScan()}
                  disabled={loading}
                >
                  <Smartphone size={15} />
                  Simular escaneo
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
