import React, { useEffect, useState } from 'react';
import { Archive, RotateCcw } from 'lucide-react';
import { useFeedback } from '../../context/FeedbackContext';
import { useFinance } from '../../context/FinanceContext';
import { CATEGORY_COLORS } from '../../data/defaults';
import type { Category, CategoryType } from '../../types/finance';
import { AlertBanner } from '../ui/AlertBanner';
import { ColorPicker, SegmentedControl } from '../ui/Controls';
import { SheetModal } from '../ui/SheetModal';

interface CategoryFormModalProps {
  open: boolean;
  editingCategory: Category | null;
  defaultType: CategoryType;
  onClose: () => void;
}

export const CategoryFormModal: React.FC<CategoryFormModalProps> = ({
  open,
  editingCategory,
  defaultType,
  onClose,
}) => {
  const { dataset, createCategory, updateCategory } = useFinance();
  const { confirm } = useFeedback();

  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>(defaultType);
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (editingCategory) {
      setName(editingCategory.name);
      setType(editingCategory.type);
      setColor(editingCategory.color);
    } else {
      setName('');
      setType(defaultType);
      setColor(CATEGORY_COLORS[dataset.categories.length % CATEGORY_COLORS.length]);
    }
  }, [open, editingCategory, defaultType, dataset.categories.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Escribe un nombre para la categoría.');
      return;
    }
    const normalized = trimmed.toLowerCase();
    const duplicate = dataset.categories.some(
      (c) =>
        !c.archived &&
        c.id !== editingCategory?.id &&
        c.type === type &&
        c.name.trim().toLowerCase() === normalized,
    );
    if (duplicate) {
      setError('Ya existe una categoría activa con ese nombre.');
      return;
    }
    setSaving(true);
    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, {
          name: name.trim(),
          type,
          color,
        });
      } else {
        await createCategory({
          name: name.trim(),
          type,
          color,
          sortOrder: dataset.categories.length,
          archived: false,
        });
      }
      onClose();
    } catch {
      // Optimistic context handles error toast
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!editingCategory) return;
    const willArchive = !editingCategory.archived;
    const ok = await confirm({
      title: willArchive ? 'Archivar categoría' : 'Restaurar categoría',
      description: willArchive
        ? 'No aparecerá al registrar nuevos movimientos, pero se mantendrá en el historial pasado.'
        : 'Volverá a estar disponible para nuevos movimientos.',
      confirmLabel: willArchive ? 'Archivar' : 'Restaurar',
      tone: willArchive ? 'danger' : 'primary',
    });
    if (!ok) return;
    await updateCategory(editingCategory.id, { archived: willArchive });
    onClose();
  };

  return (
    <SheetModal
      open={open}
      title={editingCategory ? 'Editar categoría' : 'Nueva categoría'}
      onClose={onClose}
      footer={
        <>
          {editingCategory && (
            <button
              type="button"
              className={`btn ${editingCategory.archived ? 'btn-secondary' : 'btn-danger'}`}
              onClick={handleArchiveToggle}
            >
              {editingCategory.archived ? <RotateCcw size={15} /> : <Archive size={15} />}
              {editingCategory.archived ? 'Restaurar' : 'Archivar'}
            </button>
          )}
          <button
            type="submit"
            form="cat-form"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={saving}
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </>
      }
    >
      <form
        id="cat-form"
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 13 }}
      >
        <div className="field">
          <span className="field-label">Tipo</span>
          <SegmentedControl
            value={type}
            onChange={setType}
            options={[
              { value: 'expense', label: 'Gasto', accentClass: 'is-expense' },
              { value: 'income', label: 'Ingreso', accentClass: 'is-income' },
            ]}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="cat-name">
            Nombre
          </label>
          <input
            id="cat-name"
            type="text"
            className="input"
            placeholder="Ej. Comida, Vivienda, Sueldo"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div className="field">
          <span className="field-label">Color</span>
          <ColorPicker colors={CATEGORY_COLORS} value={color} onChange={setColor} />
        </div>

        {error && <AlertBanner tone="error">{error}</AlertBanner>}
      </form>
    </SheetModal>
  );
};
