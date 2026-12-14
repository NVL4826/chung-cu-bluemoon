import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PageHeader from '../components/PageHeader';

describe('PageHeader (UX-0)', () => {
  it('renders title, description and primary actions', () => {
    render(<PageHeader title="Households" description="All households" extra={<button>New household</button>} />);
    expect(screen.getByRole('heading', { name: 'Households' })).toBeTruthy();
    expect(screen.getByText('All households')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New household' })).toBeTruthy();
  });

  it('renders Back only when onBack is provided and calls it', async () => {
    const onBack = vi.fn();
    const view = render(<PageHeader title="Invoices" onBack={onBack} />);
    await userEvent.click(screen.getByRole('button', { name: /Back/ }));
    expect(onBack).toHaveBeenCalledTimes(1);
    view.unmount();

    render(<PageHeader title="Invoices" />);
    expect(screen.queryByRole('button', { name: /Back/ })).toBeNull();
  });
});
