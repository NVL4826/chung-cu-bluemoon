import { DatePicker } from 'antd';
import dayjs from 'dayjs';
import { useLocale } from '../i18n/LocaleContext';

interface Props {
  /** Giá trị chuỗi như input native trước đây: `yyyy-MM-dd` (date) hoặc `yyyy-MM` (month). */
  value?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  picker?: 'date' | 'month';
  placeholder?: string;
  'aria-label'?: string;
  style?: React.CSSProperties;
  onChange?: (event: { target: { value: string } }) => void;
}

/**
 * Cầu nối input ngày native sang AntD DatePicker (UX-2) mà không đổi state/handler
 * của trang: value vào/ra vẫn là chuỗi `yyyy-MM-dd` / `yyyy-MM`, onChange giữ dạng
 * event `{target:{value}}` như DOM gốc. Định dạng hiển thị theo locale hiện tại
 * (VI: DD/MM/YYYY — MM/YYYY; EN: MM/DD/YYYY — MM/YYYY).
 */
export default function AppDatePicker({
  value, onChange, picker = 'date', required: _required, placeholder, style, ...rest
}: Props) {
  const { locale } = useLocale();
  const valueFormat = picker === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD';
  const parsed = value ? dayjs(value, valueFormat, true) : null;
  const dayjsValue = parsed?.isValid() ? parsed : null;
  return (
    <DatePicker
      {...rest}
      picker={picker}
      value={dayjsValue}
      format={picker === 'month' ? 'MM/YYYY' : locale === 'vi' ? 'DD/MM/YYYY' : 'MM/DD/YYYY'}
      placeholder={placeholder}
      style={{ width: '100%', ...style }}
      onChange={(date) => onChange?.({ target: { value: date ? date.format(valueFormat) : '' } })}
    />
  );
}
