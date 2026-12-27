import React, { useRef } from 'react';
import {
  Database,
  Download,
  FileSpreadsheet,
  LogOut,
  Upload,
} from 'lucide-react';
import { useFeedback } from '../../context/FeedbackContext';
import { useFinance } from '../../context/FinanceContext';
import { getMonthRange, todayIso } from '../../lib/dates';
import {
  buildBackupJson,
  buildReadableCsv,
  downloadTextFile,
  parseBackupJson,
} from '../../lib/export';
import type { ThemePreference } from '../../types/finance';
import { AlertBanner } from '../ui/AlertBanner';
import { SegmentedControl } from '../ui/Controls';

export const SettingsView: React.FC = () => {
  const {
    mode,
    user,
    dataset,
    updateSettings,
    restoreBackup,
    signOut,
    disableLocalFallback,
  } = useFinance();
  const { showToast, confirm } = useFeedback();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleThemeChange = async (theme: ThemePreference) => {
    await updateSettings({ theme });
  };

  const handleExportCsv = (scope: 'all' | 'month') => {
    const today = todayIso();
    const range = scope === 'month' ? getMonthRange(today) : undefined;
    const csv = buildReadableCsv(
      dataset,
      range ? { startDate: range.start, endDate: range.end } : undefined,
    );
    const suffix = scope === 'month' ? today.slice(0, 7) : `completo-${today}`;
    downloadTextFile(`finanzas-${suffix}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('CSV exportado', 'success');
  };

  const handleExportBackup = () => {
    const json = buildBackupJson(dataset);
    downloadTextFile(
      `finanzas-respaldo-${todayIso()}.json`,
      json,
      'application/json;charset=utf-8',
    );
    showToast('Respaldo JSON descargado', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      const ok = await confirm({
        title: 'Restaurar respaldo JSON',
        description: `Se reemplazarán tus datos actuales por ${parsed.accounts.length} cuentas y ${parsed.transactions.length} movimientos del respaldo.`,
        confirmLabel: 'Restaurar',
        tone: 'danger',
      });
      if (!ok) return;
      await restoreBackup(parsed);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Archivo de respaldo inválido',
        'error',
      );
    }
  };

  const handleSignOut = async () => {
    const ok = await confirm({
      title: 'Cerrar sesión',
      description: 'Tus datos seguirán guardados en Supabase.',
      confirmLabel: 'Cerrar sesión',
      tone: 'danger',
    });
    if (!ok) return;
    await signOut();
  };

  return (
    <div className="view-enter">
      <header className="top-header">
        <h1 className="page-title">Ajustes</h1>
      </header>

      {/* Theme */}
      <section className="ledger-box" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">Apariencia</div>
        <SegmentedControl
          value={dataset.settings.theme}
          onChange={(t) => void handleThemeChange(t)}
          options={[
            { value: 'light', label: 'Claro' },
            { value: 'dark', label: 'Oscuro' },
            { value: 'system', label: 'Sistema' },
          ]}
        />
      </section>

      {/* Export CSV */}
      <section className="ledger-box" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <FileSpreadsheet size={13} />
          <span>Exportar CSV</span>
        </div>
        <div className="stat-grid-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleExportCsv('month')}
          >
            <Download size={15} />
            Mes actual
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleExportCsv('all')}
          >
            <Download size={15} />
            Todo ({dataset.transactions.length})
          </button>
        </div>
      </section>

      {/* Backup JSON */}
      <section className="ledger-box" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <Database size={13} />
          <span>Respaldo JSON</span>
        </div>
        <div className="stat-grid-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportBackup}
          >
            <Download size={15} />
            Exportar
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} />
            Importar
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={(e) => void handleImportFile(e)}
          />
        </div>
      </section>

      {/* Supabase Account */}
      <section className="ledger-box" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">Cuenta</div>
        {mode === 'supabase' ? (
          <>
            <AlertBanner tone="success">
              <strong>{user?.email}</strong>
            </AlertBanner>
            <button
              type="button"
              className="btn btn-danger btn-full"
              onClick={() => void handleSignOut()}
            >
              <LogOut size={15} />
              Cerrar sesión
            </button>
          </>
        ) : (
          <>
            <AlertBanner tone="warn">Modo local sin Supabase</AlertBanner>
            <button
              type="button"
              className="btn btn-secondary btn-full"
              onClick={disableLocalFallback}
            >
              Conectar Supabase
            </button>
          </>
        )}
      </section>
    </div>
  );
};
