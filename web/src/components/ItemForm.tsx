/**
 * Add / edit form for a food item (FR2.1, FR2.3). Validates with the shared schema
 * before sending, and shows the API's field messages when it rejects the input.
 */
import { useState, type FormEvent } from 'react';
import { CATEGORIES, LOCATIONS, UNITS, type Category, type Location, type Unit } from '../../../shared/domain.ts';
import { fieldErrors, foodItemCreateSchema, type FoodItemCreateInput } from '../../../shared/schemas.ts';
import type { FoodItem } from '../../../shared/types.ts';
import { ApiError } from '../api.ts';
import { categoryLabel, locationLabel, t, unitLabel } from '../i18n.ts';
import { FieldError } from './FieldError.tsx';

interface Props {
  item?: FoodItem;
  onSubmit(input: FoodItemCreateInput): Promise<void>;
  onCancel(): void;
}

export function ItemForm({ item, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState<Category>(item?.category ?? 'other');
  const [quantity, setQuantity] = useState(item ? String(item.quantity) : '1');
  const [unit, setUnit] = useState<Unit>(item?.unit ?? 'pcs');
  const [expiryDate, setExpiryDate] = useState(item?.expiryDate ?? '');
  const [location, setLocation] = useState<Location | ''>(item?.location ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const raw = {
      name,
      category,
      quantity: quantity === '' ? undefined : Number(quantity),
      unit,
      expiryDate: expiryDate || null,
      location: location || null,
    };
    const parsed = foodItemCreateSchema.safeParse(raw);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error, raw));
      return;
    }
    setBusy(true);
    try {
      await onSubmit(parsed.data);
    } catch (error) {
      setErrors(error instanceof ApiError ? { ...error.fields, _: error.message } : { _: t('errors.generic') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit} data-testid="item-form" noValidate>
      <h2>{item ? t('item.formTitleEdit') : t('item.formTitleAdd')}</h2>
      <label>
        {t('item.name')}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} data-testid="item-form-name-input" />
      </label>
      <FieldError message={errors.name} testId="item-form-name-error" />
      <label>
        {t('item.category')}
        <select value={category} onChange={(e) => setCategory(e.target.value as Category)} data-testid="item-form-category-select">
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>{categoryLabel(value)}</option>
          ))}
        </select>
      </label>
      <div className="row">
        <label>
          {t('item.quantity')}
          <input type="number" inputMode="decimal" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} data-testid="item-form-quantity-input" />
        </label>
        <label>
          {t('item.unit')}
          <select value={unit} onChange={(e) => setUnit(e.target.value as Unit)} data-testid="item-form-unit-select">
            {UNITS.map((value) => (
              <option key={value} value={value}>{unitLabel(value)}</option>
            ))}
          </select>
        </label>
      </div>
      <FieldError message={errors.quantity} testId="item-form-quantity-error" />
      <label>
        {t('item.expiryDate')} {t('common.optional')}
        <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} data-testid="item-form-expiry-input" />
      </label>
      <FieldError message={errors.expiryDate} testId="item-form-expiry-error" />
      <label>
        {t('item.location')} {t('common.optional')}
        <select value={location} onChange={(e) => setLocation(e.target.value as Location | '')} data-testid="item-form-location-select">
          <option value="">{t('common.none')}</option>
          {LOCATIONS.map((value) => (
            <option key={value} value={value}>{locationLabel(value)}</option>
          ))}
        </select>
      </label>
      <FieldError message={errors._} testId="item-form-error" />
      <div className="actions">
        <button type="submit" className="primary" disabled={busy} data-testid="item-form-submit-button">{t('common.save')}</button>
        <button type="button" onClick={onCancel} data-testid="item-form-cancel-button">{t('common.cancel')}</button>
      </div>
    </form>
  );
}
