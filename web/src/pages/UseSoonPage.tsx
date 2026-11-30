/**
 * "Use soon" (FR4.2): expired, urgent and soon items, earliest first, with quick actions.
 */
import { useCallback, useEffect, useState } from 'react';
import { api, type UseSoonItem } from '../api.ts';
import { FieldError } from '../components/FieldError.tsx';
import { ItemActions } from '../components/ItemActions.tsx';
import { UrgencyBadge } from '../components/UrgencyBadge.tsx';
import { formatAmount, t } from '../i18n.ts';

export function UseSoonPage() {
  const [items, setItems] = useState<UseSoonItem[] | null>(null);
  const [error, setError] = useState<string | undefined>();

  const load = useCallback(async () => {
    try {
      setItems(await api.useSoon());
      setError(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section data-testid="use-soon-page">
      <h1>{t('useSoon.title')}</h1>
      <FieldError message={error} testId="use-soon-error" />
      {items === null && !error && <p>{t('common.loading')}</p>}
      {items?.length === 0 && <p className="card">{t('useSoon.empty')}</p>}
      <ul className="list">
        {items?.map((item) => (
          <li key={item.id} className="card" data-testid="use-soon-item-row" data-item-id={item.id}>
            <div className="row spread">
              <strong>{item.name}</strong>
              <UrgencyBadge expiryDate={item.expiryDate} />
            </div>
            <p className="muted">
              {formatAmount(item.quantity, item.unit)} · {item.expiryDate}
            </p>
            <ItemActions item={item} onChanged={() => void load()} />
          </li>
        ))}
      </ul>
    </section>
  );
}
