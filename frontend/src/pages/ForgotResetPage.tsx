import { Link } from 'react-router';
import { Button, Card, Typography } from 'antd';
import { useLocale } from '../i18n/LocaleContext';

/**
 * Quên mật khẩu: hệ thống không có tự khôi phục bằng mã qua email.
 * Ban quản trị đặt lại mật khẩu sau khi xác minh trực tiếp với cư dân (UC025),
 * nên trang này chỉ hướng dẫn liên hệ Ban quản trị — không còn hai biểu mẫu song song.
 */
export default function ForgotResetPage() {
  const { t } = useLocale();
  const F = t.pages.forgot;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Card style={{ width: 'min(420px, 92vw)' }}>
        <Typography.Title level={1} style={{ marginTop: 0 }}>{F.resetTitle}</Typography.Title>
        <Typography.Title level={5}>{F.guidanceTitle}</Typography.Title>
        <Typography.Paragraph>{F.guidanceBody}</Typography.Paragraph>
        <Typography.Paragraph>{F.guidanceStep1}</Typography.Paragraph>
        <Typography.Paragraph>{F.guidanceStep2}</Typography.Paragraph>
        <Typography.Paragraph>{F.guidanceStep3}</Typography.Paragraph>
        <Link to="/login"><Button type="primary">{F.backToSignIn}</Button></Link>
      </Card>
    </div>
  );
}
