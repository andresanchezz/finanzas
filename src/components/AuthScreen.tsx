import React, { useState } from 'react';
import { Database, Lock, Terminal } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { AlertBanner } from './ui/AlertBanner';

export const AuthScreen: React.FC = () => {
  const { isSupabaseReady, signIn, enableLocalFallback } = useFinance();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || password.length < 6) {
      setErrorMsg('Ingresa tu correo y contraseña.');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isSupabaseReady) {
    return (
      <div className="auth-wrap view-enter">
        <h1 className="page-title" style={{ fontSize: 24 }}>
          Cuentas
        </h1>

        <div className="auth-card">
          <div className="row-gap">
            <Database size={18} />
            <strong>Conectar Supabase</strong>
          </div>
          <AlertBanner tone="info">
            Configura <code>VITE_SUPABASE_URL</code> y{' '}
            <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> en <code>.env</code>.
          </AlertBanner>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={enableLocalFallback}
          >
            <Terminal size={16} />
            Continuar en modo local
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-wrap view-enter">
      <h1 className="page-title" style={{ fontSize: 24 }}>
        Cuentas
      </h1>

      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="field">
          <label className="field-label" htmlFor="auth-email">
            Correo
          </label>
          <input
            id="auth-email"
            type="email"
            className="input"
            autoComplete="email"
            placeholder="tu@correo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="auth-password">
            Contraseña
          </label>
          <input
            id="auth-password"
            type="password"
            className="input"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}

        <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
          <Lock size={15} />
          {submitting ? 'Entrando...' : 'Iniciar sesión'}
        </button>
      </form>
    </div>
  );
};
