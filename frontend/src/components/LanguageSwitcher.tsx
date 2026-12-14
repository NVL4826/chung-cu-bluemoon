import { Select } from 'antd';
import { useLocale } from '../i18n/LocaleContext';
import type { LocaleCode } from '../i18n/dictionary';

/** Chuyển VI/EN: đổi đồng bộ dictionary, locale của AntD và dayjs qua LocaleProvider. */
export default function LanguageSwitcher() {
  const { locale, setLocale, t } = useLocale();
  return (
    <Select
      aria-label={t.common.language}
      size="small"
      style={{ width: 72 }}
      value={locale}
      onChange={(value: LocaleCode) => setLocale(value)}
      options={[
        { value: 'en', label: 'EN' },
        { value: 'vi', label: 'VI' },
      ]}
    />
  );
}
