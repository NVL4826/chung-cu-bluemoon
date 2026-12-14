import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';
import { Form } from 'antd';

/**
 * Ruột AntD (Form.Item), giữ nguyên API cũ {label, children} để mọi trang đang dùng
 * tự đổi giao diện mà không phải sửa từng trang. id được bơm vào control con để
 * label htmlFor liên kết đúng (tests truy vấn theo label được giữ nguyên).
 */
export default function Field({ label, children, required, error, help }: { label: string; children: ReactNode; required?: boolean; error?: string; help?: string }) {
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = `f-${autoId}`;
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, { id })
    : children;
  return (
    // Form component={false} chỉ cung cấp context labelWrap (không render thẻ <form> lồng nhau):
    // nhãn dài trong cột grid hẹp xuống dòng trong tối đa 55% cột thay vì ép control còn vài px.
    <Form component={false} labelWrap>
      <Form.Item
        label={label}
        htmlFor={id}
        required={required}
        colon={false}
        help={error ?? help}
        validateStatus={error ? 'error' : undefined}
        labelCol={{ flex: '0 1 auto', style: { maxWidth: '55%' } }}
        style={{ marginBottom: 0 }}
      >
        {control}
      </Form.Item>
    </Form>
  );
}
