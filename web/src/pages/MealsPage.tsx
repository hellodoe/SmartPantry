/**
 * Meal ideas (FR5): choose servings and time, poll for the background result for at
 * most 30 s, then show the ideas with "you have" / "missing" ingredients. A failure or
 * a timeout shows the Romanian message and a retry (FR5.6); nothing partial is shown.
 */
import { useEffect, useRef, useState } from 'react';
import { MEAL_SERVINGS_MAX, MEAL_SERVINGS_MIN, MEAL_TIMEOUT_MS, MEAL_TIMES, type MealTime } from '../../../shared/domain.ts';
import type { MealIdea, ShoppingList } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { FieldError } from '../components/FieldError.tsx';
import { formatAmount, t } from '../i18n.ts';

const POLL_MS = 1500;
const SERVING_CHOICES = Array.from({ length: MEAL_SERVINGS_MAX - MEAL_SERVINGS_MIN + 1 }, (_, i) => i + MEAL_SERVINGS_MIN);

type State = { phase: 'idle' } | { phase: 'waiting' } | { phase: 'failed' } | { phase: 'ready'; mealId: string; ideas: MealIdea[] };

function IdeaCard({ mealId, idea, index, lists }: { mealId: string; idea: MealIdea; index: number; lists: ShoppingList[] }) {
  const [listId, setListId] = useState('');
  const [message, setMessage] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();

  async function run(action: () => Promise<unknown>, success: string) {
    setError(undefined);
    try {
      await action();
      setMessage(success);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    }
  }

  return (
    <li className="card" data-testid="meal-idea-card">
      <h2>{idea.title}</h2>
      <h3>{t('meals.have')}</h3>
      <ul>{idea.ingredients.have.map((ing, i) => <li key={i}>{ing.name} {formatAmount(ing.quantity, ing.unit)}</li>)}</ul>
      <h3>{t('meals.missing')}</h3>
      {idea.ingredients.missing.length === 0 ? (
        <p className="muted">{t('meals.nothingMissing')}</p>
      ) : (
        <ul>{idea.ingredients.missing.map((ing, i) => <li key={i}>{ing.name} {formatAmount(ing.quantity, ing.unit)}</li>)}</ul>
      )}
      <h3>{t('meals.steps')}</h3>
      <ol>{idea.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
      <div className="actions">
        <button type="button" className="primary" onClick={() => void run(() => api.cookMeal(mealId), t('meals.cookingRecorded'))} data-testid="meal-cooking-button">
          {t('meals.cooking')}
        </button>
      </div>
      {idea.ingredients.missing.length > 0 && (
        <div className="row">
          <label>
            {t('meals.chooseList')}
            <select value={listId} onChange={(e) => setListId(e.target.value)} data-testid="meal-list-select">
              <option value="">{lists.length > 0 ? lists[0]!.name : t('meals.newList')}</option>
              {lists.slice(1).map((list) => (
                <option key={list.id} value={list.id}>{list.name}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void run(() => api.addMissing(mealId, { ideaIndex: index, ...(listId ? { listId } : {}) }), t('meals.addedMissing'))}
            data-testid="meal-add-missing-button"
          >
            {t('meals.addMissing')}
          </button>
        </div>
      )}
      {message && <p className="notice">{message}</p>}
      <FieldError message={error} testId="meal-idea-error" />
    </li>
  );
}

export function MealsPage() {
  const [servings, setServings] = useState(2);
  const [time, setTime] = useState<MealTime>(30);
  const [state, setState] = useState<State>({ phase: 'idle' });
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function generate() {
    clearTimeout(timer.current);
    setState({ phase: 'waiting' });
    const deadline = Date.now() + MEAL_TIMEOUT_MS;
    try {
      const meal = await api.requestMeals({ servings, timeMinutes: time });
      const poll = async (): Promise<void> => {
        const current = await api.getMeal(meal.id);
        if (current.status === 'ready' && current.ideas) {
          setLists(await api.lists());
          setState({ phase: 'ready', mealId: current.id, ideas: current.ideas });
        } else if (current.status === 'failed' || Date.now() >= deadline) {
          setState({ phase: 'failed' });
        } else {
          timer.current = setTimeout(() => void poll().catch(() => setState({ phase: 'failed' })), POLL_MS);
        }
      };
      await poll();
    } catch {
      setState({ phase: 'failed' });
    }
  }

  return (
    <section data-testid="meals-page">
      <h1>{t('meals.title')}</h1>
      <div className="card form row">
        <label>
          {t('meals.servings')}
          <select value={servings} onChange={(e) => setServings(Number(e.target.value))} data-testid="meals-servings-select">
            {SERVING_CHOICES.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>
          {t('meals.time')}
          <select value={time} onChange={(e) => setTime(Number(e.target.value) as MealTime)} data-testid="meals-time-select">
            {MEAL_TIMES.map((value) => <option key={value} value={value}>{t('meals.minutes', { minutes: value })}</option>)}
          </select>
        </label>
        <button type="button" className="primary" disabled={state.phase === 'waiting'} onClick={() => void generate()} data-testid="meals-generate-button">
          {t('meals.generate')}
        </button>
      </div>
      {state.phase === 'waiting' && <p>{t('meals.generating')}</p>}
      {state.phase === 'failed' && (
        <div className="card" data-testid="meals-failed">
          <p>{t('meals.failed')}</p>
          <button type="button" onClick={() => void generate()} data-testid="meals-retry-button">{t('common.retry')}</button>
        </div>
      )}
      {state.phase === 'ready' && (
        <ul className="list">
          {state.ideas.map((idea, index) => (
            <IdeaCard key={index} mealId={state.mealId} idea={idea} index={index} lists={lists} />
          ))}
        </ul>
      )}
    </section>
  );
}
