import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeName } from '../../shared/domain.ts';
import { t } from '../../shared/i18n/ro.ts';
import type { FoodItem } from '../../shared/types.ts';
import { api } from '../../web/src/api.ts';
import { InventoryPage } from '../../web/src/pages/InventoryPage.tsx';
vi.mock('../../web/src/api.ts', async (importOriginal) => (await import('./api-mock.ts')).mockApiModule(importOriginal as never));

function item(name: string, expiryDate: string | null): FoodItem {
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
    createdAt: '2026-03-01T00:00:00.000Z',
    updatedAt: '2026-03-01T00:00:00.000Z',
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <InventoryPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(api.listItems).mockReset();
  vi.mocked(api.deleteItem).mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('InventoryPage', () => {
  it('offers both ways to start when the inventory is empty (FR2.6)', async () => {
    vi.mocked(api.listItems).mockResolvedValue([]);
    renderPage();

    const empty = await screen.findByTestId('inventory-empty');
    expect(within(empty).getByTestId('inventory-empty-add-button')).toHaveTextContent(t('inventory.add'));
    expect(within(empty).getByTestId('inventory-empty-scan-button')).toHaveTextContent(t('inventory.scan'));
  });

  it('asks for confirmation before deleting and deletes only when confirmed (FR2.3)', async () => {
    const milk = item('Lapte', null);
    vi.mocked(api.listItems).mockResolvedValue([milk]);
    vi.mocked(api.deleteItem).mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderPage();

    await userEvent.click(await screen.findByTestId('inventory-delete-button'));
    expect(confirm).toHaveBeenCalledWith(t('inventory.deleteConfirm', { name: 'Lapte' }));
    expect(api.deleteItem).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId('inventory-delete-button'));
    expect(api.deleteItem).toHaveBeenCalledWith(milk.id);
  });

  it('labels each item with its urgency level (FR4.1)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-10T10:00:00Z'));
    vi.mocked(api.listItems).mockResolvedValue([
      item('Smântână', '2026-03-09'),
      item('Unt', '2026-03-12'),
      item('Iaurt', '2026-03-15'),
      item('Conservă', '2026-04-30'),
      item('Sare', null),
    ]);
    renderPage();

    const rows = await screen.findAllByTestId('inventory-item-row');
    const labels = rows.map((row) => within(row).getByTestId('urgency-badge').textContent);
    expect(labels).toEqual([t('urgency.expired'), t('urgency.urgent'), t('urgency.soon'), t('urgency.ok'), t('urgency.none')]);
  });
});
