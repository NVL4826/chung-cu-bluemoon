import { useState } from 'react';
import { Link } from 'react-router';
import { Alert, Button, Card, Flex, Form, Input, Typography } from 'antd';
import { authService } from '../services/auth.service';
import { errorMessage } from '../services/api';
import { useLocale } from '../i18n/LocaleContext';

interface SendCodeValues {
  username: string;
  email: string;
}

interface ResetValues {
  code: string;
  newPassword: string;
}

export default function ForgotResetPage() {
  const { t } = useLocale();
  const F = t.pages.forgot;
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function sendCode(values: SendCodeValues) {
    setError(null);
    setSuccess(null);
    setUsername(values.username);
    try {
      const response = await authService.forgotPassword(values.email, values.username);
      setSuccess(response.message);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function reset(values: ResetValues) {
    setError(null);
    setSuccess(null);
    try {
      const response = await authService.resetPassword(username, values.code, values.newPassword);
      setSuccess(response.message);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const required = (label: string) => [{ required: true, message: label }];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Card style={{ width: 'min(420px, 92vw)' }}>
        <Typography.Title level={1} style={{ marginTop: 0 }}>{F.resetTitle}</Typography.Title>
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}
        <Form name="sendCode" layout="vertical" onFinish={(values) => void sendCode(values)}>
          <Form.Item label={F.username} name="username" rules={required(F.username)}>
            <Input autoComplete="username" onChange={(e) => setUsername(e.target.value)} />
          </Form.Item>
          <Form.Item label={F.email} name="email" rules={required(F.email)}>
            <Input type="email" autoComplete="email" />
          </Form.Item>
          <Form.Item>
            <Button block type="primary" htmlType="submit">{F.sendResetCode}</Button>
          </Form.Item>
        </Form>
        <Form name="reset" layout="vertical" onFinish={(values) => void reset(values)}>
          <Form.Item label={F.resetCode} name="code" rules={required(F.resetCode)}>
            <Input />
          </Form.Item>
          <Form.Item label={F.newPassword} name="newPassword" rules={required(F.newPassword)}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item>
            <Button block type="primary" htmlType="submit">{F.resetPasswordBtn}</Button>
          </Form.Item>
        </Form>
        <Flex justify="space-between">
          <Link to="/login">{F.backToSignIn}</Link>
        </Flex>
      </Card>
    </div>
  );
}
