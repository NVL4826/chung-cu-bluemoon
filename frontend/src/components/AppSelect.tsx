import { Children, isValidElement, type ReactNode } from 'react';
import { Select } from 'antd';

interface OptionLike {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

interface Props {
  value?: string | number;
  defaultValue?: string | number;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  style?: React.CSSProperties;
  className?: string;
  placeholder?: string;
  'aria-label'?: string;
  onChange?: (event: { target: { value: string } }) => void;
  onBlur?: () => void;
  children?: ReactNode;
}

/** Label dạng mảng toàn text/số (vd `{t.name}{t.active ? '' : ' (stopped)'}`) nối thành chuỗi
 * để AntD hiển thị và sinh title đúng; node phức tạp giữ nguyên. */
function normalizeLabel(label: ReactNode): ReactNode {
  if (Array.isArray(label)) {
    if (label.every((part) => part === null || part === undefined || typeof part === 'string' || typeof part === 'number')) {
      return label.map((part) => String(part ?? '')).join('');
    }
    return label;
  }
  return label;
}

/**
 * Cầu nối <select> cũ sang AntD Select mà không đổi handler của trang:
 * options được trích từ các <option> con (kể cả map động), onChange được bọc lại
 * thành event dạng {target:{value}} như DOM gốc. value luôn là string như trước.
 */
export default function AppSelect({ children, onChange, value, defaultValue, required: _required, ...rest }: Props) {
  const options: OptionLike[] = [];
  Children.forEach(children, (child) => {
    if (isValidElement(child) && child.type === 'option') {
      const props = child.props as { value?: string; disabled?: boolean; children?: ReactNode };
      const label = normalizeLabel(props.children);
      options.push({
        value: String(props.value ?? label ?? ''),
        label,
        disabled: props.disabled,
      });
    }
  });
  return (
    <Select
      {...rest}
      value={value === undefined ? undefined : String(value)}
      defaultValue={defaultValue === undefined ? undefined : String(defaultValue)}
      options={options}
      onChange={(next: string) => onChange?.({ target: { value: next } })}
    />
  );
}
