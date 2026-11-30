import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ReceiptLine } from '../../shared/types.ts';
import { api } from '../../web/src/api.ts';
import { ReceiptReview } from '../../web/src/components/ReceiptReview.tsx';
vi.mock('../../web/src/api.ts', async (importOriginal) => (await import('./api-mock.ts')).mockApiModule(importOriginal as never));

const line = (position: number, name: string, overrides: Partial<ReceiptLine> = {}): ReceiptLine => ({
  id: `line-${position}`,
  receiptId: 'receipt-1',
  householdId: 'hh',
  position,
  name,
  quantity: 1,
  unit: 'pcs',
  price: 5,
  confidence: 0.9,
  suggestedCategory: 'other',
  ...overrides,
});

describe('ReceiptReview (FR3.4)', () => {
  it('sends only the lines left after removing one', async () => {
    vi.mocked(api.confirmReceipt).mockResolvedValue([]);
    const onConfirmed = vi.fn();
    render(
      <ReceiptReview
        receiptId="receipt-1"
        lines={[
          line(0, 'Lapte', { unit: 'l', suggestedCategory: 'dairy' }),
          line(1, 'Detergent'),
          line(2, 'Roșii', { quantity: 0.5, unit: 'kg', suggestedCategory: 'fruit_vegetables' }),
        ]}
        onConfirmed={onConfirmed}
        onDiscarded={vi.fn()}
      />,
    );

    const removeButtons = screen.getAllByTestId('receipt-line-remove-button');
    await userEvent.click(removeButtons[1]!);
    expect(screen.getAllByTestId('receipt-line-row')).toHaveLength(2);
    await userEvent.click(screen.getByTestId('receipt-confirm-button'));

    expect(api.confirmReceipt).toHaveBeenCalledWith('receipt-1', [
      { name: 'Lapte', category: 'dairy', quantity: 1, unit: 'l', expiryDate: null, location: null },
      { name: 'Roșii', category: 'fruit_vegetables', quantity: 0.5, unit: 'kg', expiryDate: null, location: null },
    ]);
    expect(onConfirmed).toHaveBeenCalled();
  });
});
