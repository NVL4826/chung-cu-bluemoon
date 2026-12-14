import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Alert, Button, Card, Flex, Form, Input, Typography } from 'antd';
import { authService } from '../services/auth.service';
import { landingPathForToken } from '../services/tokenClaims';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../i18n/LocaleContext';
import { errorMessage } from '../services/api';

interface LoginValues {
  username: string;
  password: string;
}

const AUTH_WRAP_STYLE: React.CSSProperties = {
  minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
};

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const { t } = useLocale();
  const navigate = useNavigate();
  const location = useLocation();
  // Thông báo bàn giao từ điều hướng trước (đã đăng xuất / đã bị chặn trang quản trị / chờ kích hoạt).
  const notice = (location.state as { notice?: string } | null)?.notice;

  async function onFinish(values: LoginValues) {
    setBusy(true);
    setError(null);
    try {
      const response = await authService.login({ username: values.username, password: values.password });
      if (!response.token) {
        setError(t.pages.login.tokenError);
        return;
      }
      login(values.username, response.token);
      // Đích theo vai trò ngay tại điểm đăng nhập: hạn chế -> /profile (đổi mật khẩu),
      // quản trị -> /dashboard, cư dân -> /invoices (kênh tự phục vụ của hộ mình).
      navigate(landingPathForToken(response.token), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={AUTH_WRAP_STYLE}>
      <Card style={{ width: 'min(380px, 92vw)' }}>
        <Typography.Title level={1} style={{ marginTop: 0 }}>Blue Moon</Typography.Title>
        <Typography.Text type="secondary">{t.auth.signInSubtitle}</Typography.Text>
        {notice && <Alert type="info" showIcon style={{ margin: '12px 0' }} title={notice} />}
        {error && <Alert type="error" showIcon style={{ margin: '12px 0' }} title={error} />}
        <Form layout="vertical" onFinish={(values) => void onFinish(values)} style={{ marginTop: 12 }}>
          <Form.Item label={t.auth.username} name="username" rules={[{ required: true, message: t.auth.enterUsername }]}>
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item label={t.auth.password} name="password" rules={[{ required: true, message: t.auth.enterPassword }]}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={busy}>{t.auth.signIn}</Button>
          </Form.Item>
        </Form>
        <Flex justify="space-between">
          <Link to="/register">{t.auth.createAccount}</Link>
          <Link to="/forgot-password">{t.auth.forgotPassword}</Link>
        </Flex>
      </Card>
    </div>
  );
}
