import { useState, type FormEvent } from 'react';
import { Lock, MessageSquare } from 'lucide-react';
import { api } from '../api';
import type { AuthState } from '../types';

interface LoginScreenProps {
  demoMode: boolean;
  onSuccess: (auth: AuthState) => void;
}

export function LoginScreen({ demoMode, onSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState(demoMode ? 'admin' : '');
  const [password, setPassword] = useState(demoMode ? 'changeme123' : '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const state = await api.login(username, password);
      onSuccess(state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <div className="login-brand">
          <div className="login-logo">
            <MessageSquare size={22} />
          </div>
          <div>
            <h1>WhatsApp Concentrator</h1>
            <p>Panel multi-línea para Evolution API v2</p>
          </div>
        </div>

        {demoMode && (
          <div className="info-hint">
            <strong>Modo Demo activo:</strong> podés ingresar con{' '}
            <code>admin</code> / <code>changeme123</code> para probar el panel
            con líneas de ejemplo antes de conectar tu VPS.
          </div>
        )}

        {error && <div className="error-box">{error}</div>}

        <div className="form-field">
          <label htmlFor="login-username">Usuario</label>
          <input
            id="login-username"
            className="text-input"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="admin"
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="login-password">Contraseña</label>
          <input
            id="login-password"
            className="text-input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
          />
        </div>

        <button
          id="login-submit-btn"
          type="submit"
          className="btn btn-primary"
          disabled={loading}
          style={{ height: 42 }}
        >
          <Lock size={15} />
          {loading ? 'Ingresando...' : 'Ingresar al concentrador'}
        </button>
      </form>
    </main>
  );
}
