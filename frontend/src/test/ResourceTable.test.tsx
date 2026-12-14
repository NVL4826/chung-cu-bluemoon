import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ResourceTable from '../components/ResourceTable';

const rows = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }));

describe('ResourceTable pagination (UX-2)', () => {
  it('shows 10 rows per page by default and navigates to page 2', async () => {
    const user = userEvent.setup();
    render(<ResourceTable columns={[{ key: 'name', label: 'Name' }]} rows={rows} />);

    expect(screen.getByText('Row 1')).toBeTruthy();
    expect(screen.getByText('Row 10')).toBeTruthy();
    expect(screen.queryByText('Row 11')).toBeNull();
    expect(screen.getByText('25 records')).toBeTruthy();

    await user.click(screen.getByText('2'));
    expect(screen.getByText('Row 11')).toBeTruthy();
    expect(screen.getByText('Row 20')).toBeTruthy();
    expect(screen.queryByText('Row 21')).toBeNull();
  });

  it('pagination={false} renders all rows (server-paginated callers)', () => {
    render(<ResourceTable pagination={false} columns={[{ key: 'name', label: 'Name' }]} rows={rows} />);
    expect(screen.getByText('Row 25')).toBeTruthy();
    expect(screen.queryByText('25 records')).toBeNull();
  });
});
