/**
 * Plans page (FR7): Free, Premium and Family with prices and a short description. Paid
 * plans have an "I'd subscribe" button that records the intent and shows the test
 * message. There is no checkout and no payment.
 */
import { useState } from 'react';
import { PLAN_CATALOGUE, type Plan, type PlanId } from '../../../shared/domain.ts';
import { api } from '../api.ts';
import { FieldError } from '../components/FieldError.tsx';
import { planDescription, planName, t } from '../i18n.ts';

const isPaid = (id: PlanId): id is Plan => id === 'premium' || id === 'family';
const price = (value: number): string => value.toLocaleString('ro-RO', { minimumFractionDigits: 2 });

export function PlansPage() {
  const [message, setMessage] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();

  async function subscribe(plan: Plan) {
    setError(undefined);
    try {
      await api.registerIntent(plan);
      setMessage(t('plans.intentMessage'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    }
  }

  return (
    <section data-testid="plans-page">
      <h1>{t('plans.title')}</h1>
      {message && (
        <p className="notice" role="status" data-testid="plans-intent-message">
          {message}
        </p>
      )}
      <FieldError message={error} testId="plans-error" />
      <ul className="list">
        {PLAN_CATALOGUE.map((plan) => (
          <li key={plan.id} className="card" data-testid="plan-card" data-plan={plan.id}>
            <h2>{planName(plan.id)}</h2>
            <p className="price">
              {plan.priceMonthlyEur === 0 ? t('plans.free.price') : t('plans.perMonth', { price: price(plan.priceMonthlyEur) })}
              {plan.priceYearlyEur !== null && ` ${t('plans.perYear', { price: price(plan.priceYearlyEur) })}`}
            </p>
            <p>{planDescription(plan.id)}</p>
            {isPaid(plan.id) && (
              <button type="button" className="primary" onClick={() => void subscribe(plan.id as Plan)} data-testid={`plan-subscribe-${plan.id}-button`}>
                {t('plans.subscribe')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
