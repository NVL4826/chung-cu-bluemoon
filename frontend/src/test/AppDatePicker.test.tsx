import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import AppDatePicker from '../components/AppDatePicker';

describe('AppDatePicker (UX-2)', () => {
  it('renders a month value from yyyy-MM through the locale format', () => {
    render(<AppDatePicker picker="month" value="2026-12" placeholder="2026-12" aria-label="Month" />);
    // EN mặc định: MM/YYYY; giá trị gửi đi vẫn là yyyy-MM (kiểm chứng qua handler ở page test).
    expect(screen.getByDisplayValue('12/2026')).toBeTruthy();
  });

  it('renders a date value from yyyy-MM-dd through the locale format', () => {
    render(<AppDatePicker value="2026-12-05" aria-label="Due date" />);
    expect(screen.getByDisplayValue('12/05/2026')).toBeTruthy();
  });
});
