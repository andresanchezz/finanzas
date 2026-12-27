import React from 'react';
import { BarChart3, Plus, Settings, Tags, Wallet } from 'lucide-react';

export type NavTab = 'accounts' | 'analytics' | 'categories' | 'settings';

interface BottomNavProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  onQuickAdd: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChangeTab,
  onQuickAdd,
}) => {
  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      <button
        type="button"
        className={`nav-item ${activeTab === 'accounts' ? 'active' : ''}`}
        onClick={() => onChangeTab('accounts')}
      >
        <Wallet size={20} strokeWidth={activeTab === 'accounts' ? 2.2 : 1.75} />
        <span>Cuentas</span>
      </button>

      <button
        type="button"
        className={`nav-item ${activeTab === 'analytics' ? 'active' : ''}`}
        onClick={() => onChangeTab('analytics')}
      >
        <BarChart3 size={20} strokeWidth={activeTab === 'analytics' ? 2.2 : 1.75} />
        <span>Análisis</span>
      </button>

      <button
        type="button"
        className="nav-add-btn"
        aria-label="Registrar movimiento"
        onClick={onQuickAdd}
      >
        <Plus size={22} strokeWidth={2.4} />
      </button>

      <button
        type="button"
        className={`nav-item ${activeTab === 'categories' ? 'active' : ''}`}
        onClick={() => onChangeTab('categories')}
      >
        <Tags size={20} strokeWidth={activeTab === 'categories' ? 2.2 : 1.75} />
        <span>Categorías</span>
      </button>

      <button
        type="button"
        className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
        onClick={() => onChangeTab('settings')}
      >
        <Settings size={20} strokeWidth={activeTab === 'settings' ? 2.2 : 1.75} />
        <span>Ajustes</span>
      </button>
    </nav>
  );
};
