import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { api } from '../api';
import type { QrCodePayload } from '../types';

interface NewInstanceModalProps {
  onClose: () => void;
  onCreated: (instanceName: string, qr: QrCodePayload) => void;
}

export function NewInstanceModal({ onClose, onCreated }: NewInstanceModalProps) {
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const cleanName = name.trim();
      const { qr } = await api.createInstance(
        cleanName,
        number.trim() || undefined
      );
      onCreated(cleanName, qr);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear instancia');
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
          <h2>Nueva línea de WhatsApp</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="info-hint">
          Crea una nueva instancia en tu Evolution API v2 y genera el código QR
          para escanearlo desde el celular.
        </div>

        {error && <div className="error-box">{error}</div>}

        <div className="form-field">
          <label htmlFor="new-instance-name">Nombre de la instancia</label>
          <input
            id="new-instance-name"
            className="text-input"
            type="text"
            placeholder="Ej: Recordatorios-Veterinaria"
            value={name}
            onChange={(e) => setName(e.target.value)}
            pattern="[a-zA-Z0-9_-]{2,40}"
            title="Solo letras, números, guiones (-) o guion bajo (_)"
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="new-instance-number">
            Número de teléfono (opcional)
          </label>
          <input
            id="new-instance-number"
            className="text-input"
            type="text"
            placeholder="Ej: 5491144556677"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button
            id="create-instance-submit-btn"
            type="submit"
            className="btn btn-primary"
            disabled={loading}
          >
            <Plus size={15} />
            {loading ? 'Creando...' : 'Crear y ver QR'}
          </button>
        </div>
      </form>
    </div>
  );
}
