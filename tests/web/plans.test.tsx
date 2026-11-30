import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n/ro.ts';
import { api } from '../../web/src/api.ts';
import { PlansPage } from '../../web/src/pages/PlansPage.tsx';
vi.mock('../../web/src/api.ts', async (importOriginal) => (await import('./api-mock.ts')).mockApiModule(importOriginal as never));

describe('PlansPage (FR7)', () => {
  it('records the intent and shows the "this is a test" message after a click', async () => {
    vi.mocked(api.registerIntent).mockResolvedValue({ recorded: true });
    render(<PlansPage />);

    expect(screen.getAllByTestId('plan-card')).toHaveLength(3);
    expect(screen.queryByTestId('plans-intent-message')).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId('plan-subscribe-premium-button'));

    expect(api.registerIntent).toHaveBeenCalledWith('premium');
    expect(await screen.findByTestId('plans-intent-message')).toHaveTextContent(t('plans.intentMessage'));
  });
});
