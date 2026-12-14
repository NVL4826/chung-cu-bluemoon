import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert, Button, Card, Flex, Form, Input, Typography } from 'antd';
import { authService } from '../services/auth.service';
import { useAuth } from '../context/AuthContext';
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
        <Typography.Title level={1} style={{ marginTop: 0 }}>Create account</Typography.Title>
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} message={error} />}
        <Form layout="vertical" onFinish={(values) => void onFinish(values)}>
          <Form.Item label="Username" name="username" rules={required('Username')}>
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item label="Password" name="password" rules={required('Password')}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item label="Email" name="email" rules={required('Email')}>
            <Input type="email" autoComplete="email" />
          </Form.Item>
          <Form.Item label="Full name" name="name" rules={required('Full name')}>
            <Input autoComplete="name" />
          </Form.Item>
          <Form.Item label="Phone number" name="phoneNumber" rules={required('Phone number')}>
            <Input autoComplete="tel" />
          </Form.Item>
          <Form.Item label="Birth year" name="birthYear" rules={required('Birth year')}>
            <Input type="number" min="1900" />
          </Form.Item>
          <Form.Item label="Apartment number" name="apartmentNumber" rules={required('Apartment number')}>
            <Input />
          </Form.Item>
          <Form.Item>
            <Button block type="primary" htmlType="submit" loading={busy}>Register</Button>
          </Form.Item>
        </Form>
        <Flex justify="space-between">
          <span>Already registered?</span>
          <Link to="/login">Sign in</Link>
        </Flex>
      </Card>
    </div>
  );
}
