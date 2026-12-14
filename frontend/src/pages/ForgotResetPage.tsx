import { useState } from 'react';
import { Link } from 'react-router';
import { Alert, Button, Card, Flex, Form, Input, Typography } from 'antd';
import { authService } from '../services/auth.service';
import { errorMessage } from '../services/api';

interface SendCodeValues {
  username: string;
  email: string;
}

interface ResetValues {
  code: string;
  newPassword: string;
}

export default function ForgotResetPage() {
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
        <Typography.Title level={1} style={{ marginTop: 0 }}>Reset password</Typography.Title>
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} message={error} />}
        {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} message={success} />}
        <Form name="sendCode" layout="vertical" onFinish={(values) => void sendCode(values)}>
          <Form.Item label="Username" name="username" rules={required('Username')}>
            <Input autoComplete="username" onChange={(e) => setUsername(e.target.value)} />
          </Form.Item>
          <Form.Item label="Email" name="email" rules={required('Email')}>
            <Input type="email" autoComplete="email" />
          </Form.Item>
          <Form.Item>
            <Button block type="primary" htmlType="submit">Send reset code</Button>
          </Form.Item>
        </Form>
        <Form name="reset" layout="vertical" onFinish={(values) => void reset(values)}>
          <Form.Item label="Reset code" name="code" rules={required('Reset code')}>
            <Input />
          </Form.Item>
          <Form.Item label="New password" name="newPassword" rules={required('New password')}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item>
            <Button block type="primary" htmlType="submit">Reset password</Button>
          </Form.Item>
        </Form>
        <Flex justify="space-between">
          <Link to="/login">Back to sign in</Link>
        </Flex>
      </Card>
    </div>
  );
}
