import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LocaleProvider, { useLocale } from '../i18n/LocaleContext';
import { pickByLabel } from './selectHelper';
import LanguageSwitcher from '../components/LanguageSwitcher';

function Probe() {
  const { t, setLocale } = useLocale();
  return (
    <div>
      <span>{t.menu.dashboard}</span>
      <span>{t.auth.signIn}</span>
      <button type="button" onClick={() => setLocale('vi')}>switch-vi</button>
      <button type="button" onClick={() => setLocale('en')}>switch-en</button>
      <LanguageSwitcher />
    </div>
  );
}

describe('LocaleProvider (nền VI/EN)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to EN and switches dictionary + persists choice', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByText('Dashboard')).toBeTruthy();
    expect(screen.getByText('Sign in')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'switch-vi' }));
    expect(screen.getByText('Tổng quan')).toBeTruthy();
    expect(screen.getByText('Đăng nhập')).toBeTruthy();
    expect(localStorage.getItem('app-locale')).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');

    // LanguageSwitcher (AntD Select) quay lại EN
    await pickByLabel(user, 'Ngôn ngữ', 'EN');
    expect(screen.getByText('Dashboard')).toBeTruthy();
    expect(localStorage.getItem('app-locale')).toBe('en');
  });

  it('restores persisted locale on mount', async () => {
    localStorage.setItem('app-locale', 'vi');
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    expect(await screen.findByText('Tổng quan')).toBeTruthy();
  });
});
