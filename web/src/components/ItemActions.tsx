/**
 * Quick actions on an active item (FR2.4): consumed, used partly, thrown away.
 */
import { useState } from 'react';
import type { FoodItem } from '../../../shared/types.ts';
import { api, ApiError } from '../api.ts';
import { t } from '../i18n.ts';
import { FieldError } from './FieldError.tsx';

export function ItemActions({ item, onChanged }: { item: FoodItem; onChanged(): void }) {
  const [usingPart, setUsingPart] = useState(false);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | undefined>();

  async function run(action: () => Promise<unknown>) {
    setError(undefined);
    try {
      await action();
      setUsingPart(false);
      setAmount('');
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields.quantity ?? err.message) : t('errors.generic'));
    }
  }

  return (
    <div className="item-actions">
      <button type="button" onClick={() => run(() => api.consumeItem(item.id))} data-testid="item-consume-button">{t('inventory.consume')}</button>
      <button type="button" onClick={() => setUsingPart((open) => !open)} data-testid="item-use-part-button">{t('inventory.usePart')}</button>
      <button type="button" onClick={() => run(() => api.discardItem(item.id))} data-testid="item-discard-button">{t('inventory.discard')}</button>
      {usingPart && (
        <div className="row">
          <label>
            {t('inventory.useQuantity')}
            <input type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="item-use-part-input" />
          </label>
          <button type="button" className="primary" onClick={() => run(() => api.useItem(item.id, Number(amount)))} data-testid="item-use-part-confirm-button">
            {t('common.confirm')}
          </button>
        </div>
      )}
      <FieldError message={error} testId="item-actions-error" />
    </div>
  );
}
