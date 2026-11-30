/**
 * One render test per page that had none (UseSoon, Receipt, Meals, Shopping, Account,
 * Privacy), with `web/src/api.ts` mocked so no page reaches a server.
 */
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeName } from '../../shared/domain.ts';
import { t } from '../../shared/i18n/ro.ts';
import type { FoodItem, MealSuggestion, Receipt, ReceiptLine, ShoppingListView } from '../../shared/types.ts';
import { api, type UseSoonItem } from '../../web/src/api.ts';
import { formatAmount } from '../../web/src/i18n.ts';
import { AccountPage } from '../../web/src/pages/AccountPage.tsx';
import { MealsPage } from '../../web/src/pages/MealsPage.tsx';
import { PrivacyPage } from '../../web/src/pages/PrivacyPage.tsx';
import { RECEIPT_POLL_LIMIT_MS, ReceiptPage } from '../../web/src/pages/ReceiptPage.tsx';
import { ShoppingPage } from '../../web/src/pages/ShoppingPage.tsx';
import { UseSoonPage } from '../../web/src/pages/UseSoonPage.tsx';
vi.mock('../../web/src/api.ts', async (importOriginal) => (await import('./api-mock.ts')).mockApiModule(importOriginal as never));

const NOW = '2026-03-10T00:00:00.000Z';

function foodItem(name: string, expiryDate: string | null): FoodItem {
  return {
    id: `id-${normalizeName(name)}`,
    householdId: 'hh',
    name,
    nameNormalized: normalizeName(name),
    category: 'dairy',
    quantity: 1,
    unit: 'l',
    expiryDate,
    location: 'fridge',
    status: 'active',
    createdAt: NOW,
    updatedAt: NOW,
  };
}

/** Renders `element` at `path`, matched by `pattern`, beside a `/login` marker route. */
function renderAt(path: string, pattern: string, element: ReactElement) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={element} />
        <Route path="/login" element={<p data-testid="login-route">login</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('UseSoonPage (FR4.2)', () => {
  it('lists the items to use soon, in the order given, each with its quick actions', async () => {
    const items: UseSoonItem[] = [
      { ...foodItem('Smântână', '2026-03-09'), urgency: 'expired' },
      { ...foodItem('Iaurt', '2026-03-12'), urgency: 'urgent' },
    ];
    vi.mocked(api.useSoon).mockResolvedValue(items);
    renderAt('/use-soon', '/use-soon', <UseSoonPage />);

    const rows = await screen.findAllByTestId('use-soon-item-row');
    expect(rows.map((row) => row.getAttribute('data-item-id'))).toEqual(items.map((item) => item.id));
    expect(within(rows[0]!).getByText('Smântână')).toBeInTheDocument();
    expect(within(rows[0]!).getByTestId('item-consume-button')).toBeInTheDocument();
    expect(within(rows[1]!).getByTestId('item-discard-button')).toBeInTheDocument();
    expect(screen.queryByText(t('useSoon.empty'))).not.toBeInTheDocument();
  });
});

describe('ReceiptPage (FR3.2)', () => {
  it('shows the status of a processed receipt and its lines for review', async () => {
    const receipt: Receipt = {
      id: 'r1',
      householdId: 'hh',
      status: 'ready',
      storagePath: 'hh/r1.jpg',
      failureReason: null,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const lines: ReceiptLine[] = [
      { id: 'l1', receiptId: 'r1', householdId: 'hh', position: 0, name: 'Lapte', quantity: 1, unit: 'l', price: 7.5, confidence: 0.9, suggestedCategory: 'dairy' },
      { id: 'l2', receiptId: 'r1', householdId: 'hh', position: 1, name: 'Pâine', quantity: null, unit: null, price: 4.2, confidence: 0.8, suggestedCategory: 'bakery' },
    ];
    vi.mocked(api.getReceipt).mockResolvedValue({ receipt, lines });
    renderAt('/receipt/r1', '/receipt/:id', <ReceiptPage />);

    const label = await screen.findByTestId('receipt-status-label');
    expect(label).toHaveAttribute('data-status', 'ready');
    expect(label).toHaveTextContent(t('receipt.status.ready'));
    expect(api.getReceipt).toHaveBeenCalledWith('r1');
    expect(screen.getAllByTestId('receipt-line-row')).toHaveLength(2);
  });

  it('shows the FR3.5 failure view with manual entry when the poll returns a stuck receipt (R-02)', async () => {
    const receipt: Receipt = {
      id: 'r2',
      householdId: 'hh',
      status: 'failed',
      storagePath: null,
      failureReason: 'stuck',
      createdAt: NOW,
      updatedAt: NOW,
    };
    vi.mocked(api.getReceipt).mockResolvedValue({ receipt, lines: [] });
    renderAt('/receipt/r2', '/receipt/:id', <ReceiptPage />);

    const label = await screen.findByTestId('receipt-status-label');
    expect(label).toHaveAttribute('data-status', 'failed');
    expect(screen.getByText(t('receipt.failure.stuck'))).toBeInTheDocument();
    expect(screen.getByTestId('receipt-manual-entry-link')).toHaveAttribute('href', '/inventory?add=1');
    expect(screen.queryByText(t('receipt.canLeave'))).not.toBeInTheDocument();
    expect(api.getReceipt).toHaveBeenCalledTimes(1);
  });

  it('stops polling after RECEIPT_POLL_LIMIT_MS and shows the FR3.5 failure view with manual entry (R-02, R-13)', async () => {
    vi.useFakeTimers();
    try {
      const receipt: Receipt = {
        id: 'r3',
        householdId: 'hh',
        status: 'uploaded',
        storagePath: 'hh/r3.jpg',
        failureReason: null,
        createdAt: NOW,
        updatedAt: NOW,
      };
      vi.mocked(api.getReceipt).mockResolvedValue({ receipt, lines: [] });
      renderAt('/receipt/r3', '/receipt/:id', <ReceiptPage />);

      // Just before the limit the page is still polling and shows the pending status.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(RECEIPT_POLL_LIMIT_MS - 1);
      });
      const pollsBeforeLimit = vi.mocked(api.getReceipt).mock.calls.length;
      expect(pollsBeforeLimit).toBeGreaterThan(1);
      expect(screen.getByTestId('receipt-status-label')).toHaveAttribute('data-status', 'uploaded');
      expect(screen.getByText(t('receipt.canLeave'))).toBeInTheDocument();
      expect(screen.queryByTestId('receipt-manual-entry-link')).not.toBeInTheDocument();

      // The poll due at the limit still returns `uploaded`, so the page gives up.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      const label = screen.getByTestId('receipt-status-label');
      expect(label).toHaveAttribute('data-status', 'failed');
      expect(screen.getByText(t('receipt.failure.stuck'))).toBeInTheDocument();
      expect(screen.getByTestId('receipt-manual-entry-link')).toHaveAttribute('href', '/inventory?add=1');
      expect(screen.queryByText(t('receipt.canLeave'))).not.toBeInTheDocument();
      const pollsAtLimit = vi.mocked(api.getReceipt).mock.calls.length;
      expect(pollsAtLimit).toBe(pollsBeforeLimit + 1);

      // No further API calls after the cutoff.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
      });
      expect(api.getReceipt).toHaveBeenCalledTimes(pollsAtLimit);
      expect(vi.getTimerCount()).toBe(0);
      expect(screen.getByTestId('receipt-status-label')).toHaveAttribute('data-status', 'failed');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('MealsPage (FR5.3, FR5.5)', () => {
  it('shows ready ideas with have and missing ingredients, and records "I\'m cooking this"', async () => {
    const ready: MealSuggestion = {
      id: 'm1',
      householdId: 'hh',
      servings: 2,
      timeMinutes: 30,
      status: 'ready',
      ideas: [
        {
          title: 'Omletă cu brânză',
          ingredients: { have: [{ name: 'Ouă', quantity: 3, unit: 'pcs' }], missing: [{ name: 'Sare', quantity: null, unit: null }] },
          steps: ['Bate ouăle.', 'Prăjește.'],
        },
      ],
      createdAt: NOW,
      updatedAt: NOW,
    };
    vi.mocked(api.requestMeals).mockResolvedValue({ ...ready, status: 'pending', ideas: null });
    vi.mocked(api.getMeal).mockResolvedValue(ready);
    vi.mocked(api.lists).mockResolvedValue([]);
    vi.mocked(api.cookMeal).mockResolvedValue(undefined);
    renderAt('/meals', '/meals', <MealsPage />);

    await userEvent.click(screen.getByTestId('meals-generate-button'));

    const card = await screen.findByTestId('meal-idea-card');
    expect(api.requestMeals).toHaveBeenCalledWith({ servings: 2, timeMinutes: 30 });
    expect(within(card).getByText('Omletă cu brânză')).toBeInTheDocument();
    expect(within(card).getByText(/Ouă/)).toBeInTheDocument();
    expect(within(card).getByText(/Sare/)).toBeInTheDocument();

    await userEvent.click(within(card).getByTestId('meal-cooking-button'));
    expect(api.cookMeal).toHaveBeenCalledWith('m1');
    expect(await within(card).findByText(t('meals.cookingRecorded'))).toBeInTheDocument();
  });
});

describe('ShoppingPage (FR6.2)', () => {
  it('shows a list with the "you have X at home" notice only on the item already at home', async () => {
    const list: ShoppingListView = {
      id: 'list-1',
      householdId: 'hh',
      name: 'Piață',
      createdAt: NOW,
      items: [
        { id: 's1', listId: 'list-1', householdId: 'hh', name: 'Lapte', nameNormalized: 'lapte', quantity: 2, unit: 'l', checked: false, stockCheckResolved: false, createdAt: NOW, atHome: [{ quantity: 1, unit: 'l' }] },
        { id: 's2', listId: 'list-1', householdId: 'hh', name: 'Mere', nameNormalized: 'mere', quantity: null, unit: null, checked: false, stockCheckResolved: false, createdAt: NOW, atHome: null },
      ],
    };
    vi.mocked(api.getList).mockResolvedValue(list);
    renderAt('/shopping/list-1', '/shopping/:id', <ShoppingPage />);

    expect(await screen.findByRole('heading', { name: 'Piață' })).toBeInTheDocument();
    expect(api.getList).toHaveBeenCalledWith('list-1');
    const [milk, apples] = screen.getAllByTestId('shopping-item-row');
    expect(within(milk!).getByTestId('shopping-item-at-home')).toHaveTextContent(t('shopping.youHave', { amount: formatAmount(1, 'l') }));
    expect(within(milk!).getByTestId('shopping-item-keep-button')).toBeInTheDocument();
    expect(within(apples!).queryByTestId('shopping-item-at-home')).not.toBeInTheDocument();
  });
});

describe('AccountPage (FR8.2)', () => {
  it('enables deletion only after the confirmation word is typed, then deletes and goes to login', async () => {
    vi.mocked(api.deleteAccount).mockResolvedValue(undefined);
    renderAt('/account', '/account', <AccountPage />);

    const button = screen.getByTestId('account-delete-button');
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByTestId('account-delete-confirm-input'), 'sterge');
    expect(button).toBeDisabled();

    await userEvent.clear(screen.getByTestId('account-delete-confirm-input'));
    await userEvent.type(screen.getByTestId('account-delete-confirm-input'), t('account.deleteWord'));
    expect(button).toBeEnabled();
    await userEvent.click(button);

    expect(api.deleteAccount).toHaveBeenCalledWith(t('account.deleteWord'));
    expect(await screen.findByTestId('login-route')).toBeInTheDocument();
  });
});

describe('PrivacyPage (FR8.1)', () => {
  it('says what is stored, what goes to the AI provider, that photos are deleted and how to delete the account', () => {
    vi.mocked(api.isLoggedIn).mockReturnValue(false);
    renderAt('/privacy', '/privacy', <PrivacyPage />);

    const page = screen.getByTestId('privacy-page');
    for (const heading of ['privacy.storedTitle', 'privacy.whyTitle', 'privacy.aiTitle', 'privacy.photosTitle', 'privacy.deleteTitle'] as const) {
      expect(within(page).getByRole('heading', { name: t(heading) })).toBeInTheDocument();
    }
    const text = page.textContent ?? '';
    // What is stored: account email, food items, receipt lines, shopping lists, meal ideas, usage events.
    for (const stored of ['Emailul contului', 'inventar', 'bonuri', 'listele de cumpărături', 'ideile de mese', 'evenimentele de utilizare']) {
      expect(text).toContain(stored);
    }
    // What is sent to the AI provider (FR3, FR5).
    expect(text).toContain('doar imaginea bonului');
    expect(text).toContain('Nu trimitem emailul');
    // Receipt photos are deleted (FR3.6).
    expect(text).toMatch(/Poza unui bon este ștearsă/);
    // How to delete the account.
    expect(text).toContain('ecranul Cont');
    // Reachable from the login screen: a logged-out reader gets a way back.
    expect(screen.getByTestId('privacy-back-to-login-link')).toHaveAttribute('href', '/login');
  });

  it('hides the back-to-login link from a logged-in reader', () => {
    vi.mocked(api.isLoggedIn).mockReturnValue(true);
    renderAt('/privacy', '/privacy', <PrivacyPage />);

    expect(screen.getByTestId('privacy-page')).toBeInTheDocument();
    expect(screen.queryByTestId('privacy-back-to-login-link')).not.toBeInTheDocument();
  });
});
