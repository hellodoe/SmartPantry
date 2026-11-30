/**
 * Inventory (FR2): filters by category and location, add / edit form, delete with
 * confirmation, quick actions, urgency badges, and the empty state with the two ways
 * to start (FR2.6).
 */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CATEGORIES, LOCATIONS } from '../../../shared/domain.ts';
import type { FoodItemCreateInput } from '../../../shared/schemas.ts';
import type { FoodItem } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { FieldError } from '../components/FieldError.tsx';
import { ItemActions } from '../components/ItemActions.tsx';
import { ItemForm } from '../components/ItemForm.tsx';
import { UrgencyBadge } from '../components/UrgencyBadge.tsx';
import { categoryLabel, formatAmount, locationLabel, t } from '../i18n.ts';

type Editing = { mode: 'add' } | { mode: 'edit'; item: FoodItem } | null;

export function InventoryPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState<FoodItem[] | null>(null);
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [editing, setEditing] = useState<Editing>(params.get('add') ? { mode: 'add' } : null);
  const [error, setError] = useState<string | undefined>();

  const load = useCallback(async () => {
    try {
      setItems(await api.listItems({ category, location }));
      setError(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    }
  }, [category, location]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(input: FoodItemCreateInput) {
    if (editing?.mode === 'edit') await api.updateItem(editing.item.id, input);
    else await api.addItem(input);
    setEditing(null);
    if (params.get('add')) setParams({});
    await load();
  }

  async function remove(item: FoodItem) {
    if (!window.confirm(t('inventory.deleteConfirm', { name: item.name }))) return;
    try {
      await api.deleteItem(item.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    }
  }

  if (editing) {
    return <ItemForm item={editing.mode === 'edit' ? editing.item : undefined} onSubmit={save} onCancel={() => setEditing(null)} />;
  }

  const filtered = category !== '' || location !== '';
  const isEmpty = items !== null && items.length === 0 && !filtered;

  return (
    <section data-testid="inventory-page">
      <div className="page-head">
        <h1>{t('inventory.title')}</h1>
        {!isEmpty && (
          <button type="button" className="primary" onClick={() => setEditing({ mode: 'add' })} data-testid="inventory-add-button">
            {t('inventory.add')}
          </button>
        )}
      </div>
      <FieldError message={error} testId="inventory-error" />
      {items === null && !error && <p>{t('common.loading')}</p>}

      {isEmpty ? (
        <div className="card empty" data-testid="inventory-empty">
          <h2>{t('inventory.emptyTitle')}</h2>
          <p>{t('inventory.emptyText')}</p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => setEditing({ mode: 'add' })} data-testid="inventory-empty-add-button">
              {t('inventory.add')}
            </button>
            <button type="button" onClick={() => navigate('/receipt')} data-testid="inventory-empty-scan-button">
              {t('inventory.scan')}
            </button>
          </div>
        </div>
      ) : (
        items !== null && (
          <>
            <div className="filters row">
              <label>
                {t('inventory.filterCategory')}
                <select value={category} onChange={(e) => setCategory(e.target.value)} data-testid="inventory-category-filter">
                  <option value="">{t('common.all')}</option>
                  {CATEGORIES.map((value) => (
                    <option key={value} value={value}>{categoryLabel(value)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('inventory.filterLocation')}
                <select value={location} onChange={(e) => setLocation(e.target.value)} data-testid="inventory-location-filter">
                  <option value="">{t('common.all')}</option>
                  {LOCATIONS.map((value) => (
                    <option key={value} value={value}>{locationLabel(value)}</option>
                  ))}
                </select>
              </label>
            </div>
            {items.length === 0 && <p>{t('inventory.noResults')}</p>}
            <ul className="list" data-testid="inventory-list">
              {items.map((item) => (
                <li key={item.id} className="card" data-testid="inventory-item-row" data-item-id={item.id}>
                  <div className="row spread">
                    <strong>{item.name}</strong>
                    <UrgencyBadge expiryDate={item.expiryDate} />
                  </div>
                  <p className="muted">
                    {formatAmount(item.quantity, item.unit)} · {categoryLabel(item.category)}
                    {item.location ? ` · ${locationLabel(item.location)}` : ''}
                    {item.expiryDate ? ` · ${item.expiryDate}` : ''}
                  </p>
                  <ItemActions item={item} onChanged={() => void load()} />
                  <div className="actions">
                    <button type="button" onClick={() => setEditing({ mode: 'edit', item })} data-testid="inventory-edit-button">{t('common.edit')}</button>
                    <button type="button" className="danger" onClick={() => void remove(item)} data-testid="inventory-delete-button">{t('common.delete')}</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )
      )}
    </section>
  );
}
