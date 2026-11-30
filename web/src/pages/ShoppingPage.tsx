/**
 * Shopping lists (FR6): create lists, add items, see "you have X at home" with keep /
 * reduce / remove, and check items off without touching the inventory.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { UNITS, type Unit } from '../../../shared/domain.ts';
import { fieldErrors, shoppingItemCreateSchema, shoppingListCreateSchema } from '../../../shared/schemas.ts';
import type { ShoppingItemView, ShoppingList, ShoppingListView } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { FieldError } from '../components/FieldError.tsx';
import { formatAmount, t, unitLabel } from '../i18n.ts';

function ListsOverview() {
  const [lists, setLists] = useState<ShoppingList[] | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();

  const load = useCallback(async () => {
    try {
      setLists(await api.lists());
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent) {
    event.preventDefault();
    const parsed = shoppingListCreateSchema.safeParse({ name });
    if (!parsed.success) {
      setError(fieldErrors(parsed.error, { name }).name);
      return;
    }
    try {
      await api.createList(parsed.data.name);
      setName('');
      setError(undefined);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    }
  }

  return (
    <section data-testid="shopping-lists-page">
      <h1>{t('shopping.title')}</h1>
      <form className="card row" onSubmit={create}>
        <label>
          {t('shopping.listName')}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} data-testid="shopping-list-name-input" />
        </label>
        <button type="submit" className="primary" data-testid="shopping-list-create-button">{t('shopping.create')}</button>
      </form>
      <FieldError message={error} testId="shopping-lists-error" />
      {lists?.length === 0 && <p>{t('shopping.empty')}</p>}
      <ul className="list">
        {lists?.map((list) => (
          <li key={list.id} className="card">
            <Link to={`/shopping/${list.id}`} data-testid="shopping-list-link">{list.name}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ShoppingRow({ listId, item, onChanged }: { listId: string; item: ShoppingItemView; onChanged(): void }) {
  const [reducing, setReducing] = useState(false);
  const [quantity, setQuantity] = useState(item.quantity === null ? '' : String(item.quantity));
  const [error, setError] = useState<string | undefined>();

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      setError(undefined);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    }
  }

  const atHome = item.atHome?.map((entry) => formatAmount(entry.quantity, entry.unit)).join(', ');
  return (
    <li className="card" data-testid="shopping-item-row" data-item-id={item.id}>
      <label className="row">
        <input
          type="checkbox"
          checked={item.checked}
          onChange={(e) => void run(() => api.updateListItem(listId, item.id, { checked: e.target.checked }))}
          data-testid="shopping-item-checkbox"
        />
        <span className={item.checked ? 'checked' : ''}>
          {item.name} {formatAmount(item.quantity, item.unit)}
        </span>
      </label>
      {atHome && (
        <div className="notice" data-testid="shopping-item-at-home">
          <p>{t('shopping.youHave', { amount: atHome })}</p>
          <div className="actions">
            <button type="button" onClick={() => void run(() => api.updateListItem(listId, item.id, { keep: true }))} data-testid="shopping-item-keep-button">
              {t('shopping.keep')}
            </button>
            <button type="button" onClick={() => setReducing((open) => !open)} data-testid="shopping-item-reduce-button">{t('shopping.reduce')}</button>
            <button type="button" className="danger" onClick={() => void run(() => api.removeListItem(listId, item.id))} data-testid="shopping-item-remove-button">
              {t('shopping.remove')}
            </button>
          </div>
          {reducing && (
            <div className="row">
              <input type="number" inputMode="decimal" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} data-testid="shopping-item-reduce-input" />
              <button type="button" className="primary" onClick={() => void run(() => api.updateListItem(listId, item.id, { quantity: Number(quantity) }))} data-testid="shopping-item-reduce-confirm-button">
                {t('common.save')}
              </button>
            </div>
          )}
        </div>
      )}
      {!atHome && (
        <button type="button" className="link danger" onClick={() => void run(() => api.removeListItem(listId, item.id))} data-testid="shopping-item-delete-button">
          {t('shopping.remove')}
        </button>
      )}
      <FieldError message={error} testId="shopping-item-error" />
    </li>
  );
}

function ListDetail({ id }: { id: string }) {
  const [list, setList] = useState<ShoppingListView | null>(null);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<Unit | ''>('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      setList(await api.getList(id));
    } catch (err) {
      setErrors({ _: err instanceof Error ? err.message : t('errors.generic') });
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function add(event: FormEvent) {
    event.preventDefault();
    const raw = { name, quantity: quantity === '' ? null : Number(quantity), unit: unit || null };
    const parsed = shoppingItemCreateSchema.safeParse(raw);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error, raw));
      return;
    }
    try {
      await api.addListItem(id, parsed.data);
      setName('');
      setQuantity('');
      setUnit('');
      setErrors({});
      await load();
    } catch (err) {
      setErrors({ _: err instanceof Error ? err.message : t('errors.generic') });
    }
  }

  return (
    <section data-testid="shopping-list-page">
      <Link to="/shopping" data-testid="shopping-back-link">{t('shopping.back')}</Link>
      <h1>{list?.name ?? t('common.loading')}</h1>
      <form className="card form" onSubmit={add}>
        <label>
          {t('shopping.itemName')}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} data-testid="shopping-item-name-input" />
        </label>
        <FieldError message={errors.name} testId="shopping-item-name-error" />
        <div className="row">
          <label>
            {t('item.quantity')} {t('common.optional')}
            <input type="number" inputMode="decimal" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} data-testid="shopping-item-quantity-input" />
          </label>
          <label>
            {t('item.unit')}
            <select value={unit} onChange={(e) => setUnit(e.target.value as Unit | '')} data-testid="shopping-item-unit-select">
              <option value="">{t('common.none')}</option>
              {UNITS.map((value) => <option key={value} value={value}>{unitLabel(value)}</option>)}
            </select>
          </label>
        </div>
        <FieldError message={errors.quantity} testId="shopping-item-quantity-error" />
        <button type="submit" className="primary" data-testid="shopping-item-add-button">{t('shopping.addItem')}</button>
      </form>
      <FieldError message={errors._} testId="shopping-list-error" />
      {list?.items.length === 0 && <p>{t('shopping.noItems')}</p>}
      <ul className="list">
        {list?.items.map((item) => <ShoppingRow key={item.id} listId={id} item={item} onChanged={() => void load()} />)}
      </ul>
    </section>
  );
}

export function ShoppingPage() {
  const { id } = useParams();
  return id ? <ListDetail key={id} id={id} /> : <ListsOverview />;
}
