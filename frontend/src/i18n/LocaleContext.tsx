import { createContext, useContext, useCallback, useEffect, useState, type ReactNode } from 'react';
import { App, ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import { dictionaries, type Dictionary, type LocaleCode } from './dictionary';

interface LocaleContextValue {
  locale: LocaleCode;
  setLocale: (locale: LocaleCode) => void;
  t: Dictionary;
}

// Mặc định EN khi page test render không có provider (giữ nguyên hành vi test cũ).
const defaultValue: LocaleContextValue = {
  locale: 'en',
  setLocale: () => undefined,
  t: dictionaries.en,
};
const LocaleContext = createContext<LocaleContextValue>(defaultValue);

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}

const STORAGE_KEY = 'app-locale';

function initialLocale(): LocaleCode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'vi' ? 'vi' : 'en';
  } catch {
    return 'en';
  }
}

export default function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(initialLocale);

  const setLocale = useCallback((next: LocaleCode) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage không khả dụng (test/private mode) — vẫn đổi locale trong phiên.
    }
  }, []);

  useEffect(() => {
    dayjs.locale(locale === 'vi' ? 'vi' : 'en');
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t: dictionaries[locale] }}>
      <ConfigProvider
        locale={locale === 'vi' ? viVN : enUS}
        theme={{ token: { colorPrimary: '#1464c0', borderRadius: 8 } }}
      >
        <App>{children}</App>
      </ConfigProvider>
    </LocaleContext.Provider>
  );
}
