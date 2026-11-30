/**
 * Receipt review (FR3.3, FR3.4): each extracted line is editable (name, quantity, unit,
 * category, location, expiry date) and can be removed. Only the remaining lines are
 * sent on confirmation. Values that were not printed start empty and are never invented.
 */
import { useState } from 'react';
import { CATEGORIES, LOCATIONS, UNITS, type Category, type Location, type Unit } from '../../../shared/domain.ts';
import { fieldErrors, receiptConfirmSchema } from '../../../shared/schemas.ts';
import type { ReceiptLine } from '../../../shared/types.ts';
import { api, ApiError } from '../api.ts';
import { FieldError } from './FieldError.tsx';
import { categoryLabel, formatAmount, locationLabel, t, unitLabel } from '../i18n.ts';

interface Row {
  key: string;
  name: string;
  quantity: string;
  unit: Unit;
  category: Category;
  location: Location | '';
  expiryDate: string;
  price: number | null;
  confidence: number | null;
}

const isUnit = (value: string | null): value is Unit => value !== null && (UNITS as readonly string[]).includes(value);

function toRow(line: ReceiptLine): Row {
  return {
    key: line.id,
    name: line.name,
    quantity: line.quantity === null ? '' : String(line.quantity),
    unit: isUnit(line.unit) ? line.unit : 'pcs',
    category: line.suggestedCategory ?? 'other',
    location: '',
    expiryDate: '',
    price: line.price,
    confidence: line.confidence,
  };
}

interface Props {
  receiptId: string;
  lines: ReceiptLine[];
  onConfirmed(): void;
  onDiscarded(): void;
}

export function ReceiptReview({ receiptId, lines, onConfirmed, onDiscarded }: Props) {
  const [rows, setRows] = useState<Row[]>(() => lines.map(toRow));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const update = (key: string, patch: Partial<Row>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const remove = (key: string) => setRows((current) => current.filter((row) => row.key !== key));

  async function confirm() {
    const raw = {
      lines: rows.map((row) => ({
        name: row.name,
        category: row.category,
        quantity: row.quantity === '' ? undefined : Number(row.quantity),
        unit: row.unit,
        expiryDate: row.expiryDate || null,
        location: row.location || null,
      })),
    };
    const parsed = receiptConfirmSchema.safeParse(raw);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error, raw));
      return;
    }
    setBusy(true);
    try {
      await api.confirmReceipt(receiptId, parsed.data.lines);
      onConfirmed();
    } catch (error) {
      setErrors(error instanceof ApiError ? { ...error.fields, _: error.message } : { _: t('errors.generic') });
    } finally {
      setBusy(false);
    }
  }

  async function discard() {
    try {
      await api.discardReceipt(receiptId);
      onDiscarded();
    } catch (error) {
      setErrors({ _: error instanceof Error ? error.message : t('errors.generic') });
    }
  }

  return (
    <section data-testid="receipt-review">
      <h2>{t('receipt.reviewTitle')}</h2>
      <p className="muted">{t('receipt.reviewHint')}</p>
      {rows.length === 0 && <p>{t('receipt.noLines')}</p>}
      <ul className="list">
        {rows.map((row, index) => (
          <li key={row.key} className="card form" data-testid="receipt-line-row">
            <label>
              {t('item.name')}
              <input value={row.name} onChange={(e) => update(row.key, { name: e.target.value })} maxLength={100} data-testid="receipt-line-name-input" />
            </label>
            <FieldError message={errors[`lines.${index}.name`]} testId="receipt-line-name-error" />
            <div className="row">
              <label>
                {t('item.quantity')}
                <input type="number" inputMode="decimal" min="0" step="any" value={row.quantity} onChange={(e) => update(row.key, { quantity: e.target.value })} data-testid="receipt-line-quantity-input" />
              </label>
              <label>
                {t('item.unit')}
                <select value={row.unit} onChange={(e) => update(row.key, { unit: e.target.value as Unit })} data-testid="receipt-line-unit-select">
                  {UNITS.map((value) => (
                    <option key={value} value={value}>{unitLabel(value)}</option>
                  ))}
                </select>
              </label>
            </div>
            <FieldError message={errors[`lines.${index}.quantity`]} testId="receipt-line-quantity-error" />
            <div className="row">
              <label>
                {t('item.category')}
                <select value={row.category} onChange={(e) => update(row.key, { category: e.target.value as Category })} data-testid="receipt-line-category-select">
                  {CATEGORIES.map((value) => (
                    <option key={value} value={value}>{categoryLabel(value)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('item.location')}
                <select value={row.location} onChange={(e) => update(row.key, { location: e.target.value as Location | '' })} data-testid="receipt-line-location-select">
                  <option value="">{t('common.none')}</option>
                  {LOCATIONS.map((value) => (
                    <option key={value} value={value}>{locationLabel(value)}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              {t('item.expiryDate')} {t('common.optional')}
              <input type="date" value={row.expiryDate} onChange={(e) => update(row.key, { expiryDate: e.target.value })} data-testid="receipt-line-expiry-input" />
            </label>
            <p className="muted">
              {row.price !== null && `${t('receipt.price')}: ${formatAmount(row.price, 'RON')}`}
              {row.confidence !== null && ` · ${t('receipt.confidence')}: ${Math.round(row.confidence * 100)}%`}
            </p>
            <button type="button" className="danger" onClick={() => remove(row.key)} data-testid="receipt-line-remove-button">
              {t('receipt.removeLine')}
            </button>
          </li>
        ))}
      </ul>
      <FieldError message={errors.lines ?? errors._} testId="receipt-review-error" />
      <div className="actions">
        <button type="button" className="primary" disabled={busy || rows.length === 0} onClick={() => void confirm()} data-testid="receipt-confirm-button">
          {t('receipt.confirm')}
        </button>
        <button type="button" onClick={() => void discard()} data-testid="receipt-discard-button">{t('receipt.discard')}</button>
      </div>
    </section>
  );
}
