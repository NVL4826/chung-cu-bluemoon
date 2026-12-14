import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert, Button, Card, Flex, Form, Input, Typography } from 'antd';
import { authService } from '../services/auth.service';
import { isRestrictedToken } from '../services/tokenClaims';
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

  async function onFinish(values: LoginValues) {
    setBusy(true);
    setError(null);
    try {
      const response = await authService.login({ username: values.username, password: values.password });
      if (!response.token) {
        setError('Login did not return a token.');
        return;
      }
      login(values.username, response.token);
      // Phiên hạn chế (phải đổi mật khẩu lần đầu) chỉ vào được /profile phía backend;
      // tính trực tiếp từ token vừa nhận vì state context cập nhật bất đồng bộ.
      navigate(isRestrictedToken(response.token) ? '/profile' : '/dashboard', { replace: true });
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
        {error && <Alert type="error" showIcon style={{ margin: '12px 0' }} message={error} />}
        <Form layout="vertical" onFinish={(values) => void onFinish(values)} style={{ marginTop: 12 }}>
          <Form.Item label={t.auth.username} name="username" rules={[{ required: true, message: t.auth.username }]}>
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item label={t.auth.password} name="password" rules={[{ required: true, message: t.auth.password }]}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item>
            <Button block type="primary" htmlType="submit" loading={busy}>{t.auth.signIn}</Button>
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
