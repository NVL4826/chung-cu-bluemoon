import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert, Button, Card, Flex, Form, Input, Typography } from 'antd';
import { authService } from '../services/auth.service';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../i18n/LocaleContext';
import { errorMessage } from '../services/api';

interface RegisterValues {
  username: string;
  password: string;
  email: string;
  name: string;
  phoneNumber: string;
  birthYear: string;
  apartmentNumber: string;
}

export default function RegisterPage() {
  const { t } = useLocale();
  const R = t.pages.register;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function onFinish(values: RegisterValues) {
    setBusy(true);
    setError(null);
    try {
      const response = await authService.register({
        username: values.username,
        password: values.password,
        email: values.email,
        name: values.name,
        phoneNumber: values.phoneNumber,
        birthYear: Number(values.birthYear),
        apartmentNumber: values.apartmentNumber,
      });
      if (response.token) {
        login(values.username, response.token);
        navigate('/dashboard');
      } else {
        navigate('/login');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const required = (label: string) => [{ required: true, message: label }];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Card style={{ width: 'min(420px, 92vw)' }}>
        <Typography.Title level={1} style={{ marginTop: 0 }}>{t.auth.createAccount}</Typography.Title>
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form layout="vertical" onFinish={(values) => void onFinish(values)}>
          <Form.Item label={R.username} name="username" rules={required(R.username)}>
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item label={R.password} name="password" rules={required(R.password)}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item label={R.email} name="email" rules={required(R.email)}>
            <Input type="email" autoComplete="email" />
          </Form.Item>
          <Form.Item label={R.fullName} name="name" rules={required(R.fullName)}>
            <Input autoComplete="name" />
          </Form.Item>
          <Form.Item label={R.phoneNumber} name="phoneNumber" rules={required(R.phoneNumber)}>
            <Input autoComplete="tel" />
          </Form.Item>
          <Form.Item label={R.birthYear} name="birthYear" rules={required(R.birthYear)}>
            <Input type="number" min="1900" />
          </Form.Item>
          <Form.Item label={R.apartmentNumber} name="apartmentNumber" rules={required(R.apartmentNumber)}>
            <Input />
          </Form.Item>
          <Form.Item>
            <Button block type="primary" htmlType="submit" loading={busy}>{R.register}</Button>
          </Form.Item>
        </Form>
        <Flex justify="space-between">
          <span>{R.alreadyRegistered}</span>
          <Link to="/login">{R.signIn}</Link>
        </Flex>
      </Card>
    </div>
  );
}
