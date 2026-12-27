import React, { useMemo, useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useFeedback } from '../../context/FeedbackContext';
import { useFinance } from '../../context/FinanceContext';
import type { Category, CategoryType, Subcategory } from '../../types/finance';
import { SegmentedControl } from '../ui/Controls';
import { CategoryFormModal } from './CategoryFormModal';

export const CategoriesView: React.FC = () => {
  const { dataset, createSubcategory, updateSubcategory } = useFinance();
  const { confirm, showToast } = useFeedback();

  const [tab, setTab] = useState<CategoryType>('expense');
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [newSubByCat, setNewSubByCat] = useState<Record<string, string>>({});

  const { activeCats, archivedCats } = useMemo(() => {
    const active: Category[] = [];
    const archived: Category[] = [];
    for (const c of dataset.categories) {
      if (c.type !== tab) continue;
      if (c.archived) archived.push(c);
      else active.push(c);
    }
    active.sort((a, b) => a.sortOrder - b.sortOrder);
    return { activeCats: active, archivedCats: archived };
  }, [dataset.categories, tab]);

  const subsByCat = useMemo(() => {
    const map = new Map<string, Subcategory[]>();
    for (const s of dataset.subcategories) {
      const list = map.get(s.categoryId) ?? [];
      list.push(s);
      map.set(s.categoryId, list);
    }
    return map;
  }, [dataset.subcategories]);

  const handleAddSub = async (e: React.FormEvent, categoryId: string) => {
    e.preventDefault();
    const name = (newSubByCat[categoryId] ?? '').trim();
    if (!name) {
      showToast('Escribe el nombre de la subcategoría', 'error');
      return;
    }
    const duplicate = (subsByCat.get(categoryId) ?? []).some(
      (s) => !s.archived && s.name.trim().toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      showToast('Ya existe esa subcategoría', 'error');
      return;
    }
    setNewSubByCat((prev) => ({ ...prev, [categoryId]: '' }));
    await createSubcategory({ categoryId, name, archived: false });
  };

  const handleToggleSubArchive = async (sub: Subcategory) => {
    const willArchive = !sub.archived;
    const ok = await confirm({
      title: willArchive ? 'Archivar subcategoría' : 'Restaurar subcategoría',
      description: willArchive
        ? `"${sub.name}" se ocultará al crear movimientos, manteniendo su historial.`
        : `"${sub.name}" volverá a estar disponible.`,
      confirmLabel: willArchive ? 'Archivar' : 'Restaurar',
      tone: willArchive ? 'danger' : 'primary',
    });
    if (!ok) return;
    await updateSubcategory(sub.id, { archived: willArchive });
  };

  const renderCategoryBlock = (cat: Category) => {
    const subs = (subsByCat.get(cat.id) ?? []).filter(
      (s) => showArchived || !s.archived,
    );

    return (
      <div
        key={cat.id}
        className="ledger-box"
        style={{
          overflow: 'hidden',
          opacity: cat.archived ? 0.65 : 1,
        }}
      >
        <div
          className="row-between"
          style={{
            padding: '11px 12px',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div className="row-gap" style={{ minWidth: 0 }}>
            <span
              style={{
                width: 11,
                height: 11,
                borderRadius: 2,
                backgroundColor: cat.color,
                flexShrink: 0,
              }}
            />
            <strong
              style={{
                fontSize: 15,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {cat.name}
            </strong>
            {cat.archived && <span className="auto-badge">Archivada</span>}
          </div>

          <button
            type="button"
            className="btn-icon"
            style={{ width: 32, height: 32 }}
            aria-label={`Editar ${cat.name}`}
            onClick={() => {
              setEditingCategory(cat);
              setModalOpen(true);
            }}
          >
            <Pencil size={14} />
          </button>
        </div>

        {/* Subcategories */}
        <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {subs.length > 0 && (
            <div className="chips-wrap">
              {subs.map((sub) => (
                <span
                  key={sub.id}
                  className="chip"
                  style={{
                    padding: '4px 8px',
                    fontSize: 12.5,
                    opacity: sub.archived ? 0.55 : 1,
                    background: 'var(--surface-alt)',
                  }}
                >
                  <span>{sub.name}</span>
                  <button
                    type="button"
                    disabled={sub.id.startsWith('temp-')}
                    aria-label={sub.archived ? 'Restaurar subcategoría' : 'Archivar subcategoría'}
                    onClick={() => void handleToggleSubArchive(sub)}
                    style={{
                      display: 'inline-flex',
                      color: 'var(--ink-muted)',
                      marginLeft: 2,
                      opacity: sub.id.startsWith('temp-') ? 0.35 : 1,
                    }}
                  >
                    {sub.archived ? <RotateCcw size={12} /> : <Archive size={12} />}
                  </button>
                </span>
              ))}
            </div>
          )}

          {!cat.archived && (
            <form
              onSubmit={(e) => void handleAddSub(e, cat.id)}
              className="row-gap"
              style={{ gap: 6 }}
            >
              <input
                type="text"
                className="input"
                style={{ height: 34, fontSize: 13 }}
                placeholder="Nueva subcategoría..."
                value={newSubByCat[cat.id] ?? ''}
                onChange={(e) =>
                  setNewSubByCat((prev) => ({ ...prev, [cat.id]: e.target.value }))
                }
              />
              <button type="submit" className="btn btn-secondary btn-sm" style={{ height: 34 }}>
                <Plus size={14} />
                Añadir
              </button>
            </form>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="view-enter">
      <header className="top-header">
        <h1 className="page-title">Categorías</h1>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            setEditingCategory(null);
            setModalOpen(true);
          }}
        >
          <Plus size={15} />
          Categoría
        </button>
      </header>

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: 'expense', label: 'Gastos', accentClass: 'is-expense' },
          { value: 'income', label: 'Ingresos', accentClass: 'is-income' },
        ]}
      />

      {activeCats.length === 0 ? (
        <div className="empty-state">
          No tienes categorías de {tab === 'expense' ? 'gastos' : 'ingresos'}.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {activeCats.map(renderCategoryBlock)}
        </div>
      )}

      {archivedCats.length > 0 && (
        <div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowArchived((prev) => !prev)}
          >
            {showArchived ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            Archivadas ({archivedCats.length})
          </button>
          {showArchived && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
              {archivedCats.map(renderCategoryBlock)}
            </div>
          )}
        </div>
      )}

      <CategoryFormModal
        open={modalOpen}
        editingCategory={editingCategory}
        defaultType={tab}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
};
