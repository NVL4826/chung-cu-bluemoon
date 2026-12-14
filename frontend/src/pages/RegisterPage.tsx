import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert, Button, Card, Flex, Form, Input, Typography } from 'antd';
import { authService } from '../services/auth.service';
import { useLocale } from '../i18n/LocaleContext';
import { errorMessage } from '../services/api';

interface RegisterValues {
  username: string;
  password: string;
  confirmPassword: string;
  email?: string;
  name: string;
  phoneNumber: string;
  birthYear: string;
  apartmentNumber: string;
}

const USERNAME_RE = /^(?=.{4,30}$)(?!.*[._]{2})[a-z0-9](?:[a-z0-9._]*[a-z0-9])?$/;

export default function RegisterPage() {
  const { t } = useLocale();
  const R = t.pages.register;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm<RegisterValues>();
  const navigate = useNavigate();

  async function onFinish(values: RegisterValues) {
    setBusy(true);
    setError(null);
    try {
      // Tự đăng ký chỉ tạo tài khoản chờ kích hoạt: không mở phiên dù API có trả token hay không.
      await authService.register({
        username: values.username,
        password: values.password,
        email: values.email?.trim() ? values.email.trim() : '',
        name: values.name,
        phoneNumber: values.phoneNumber,
        birthYear: Number(values.birthYear),
        apartmentNumber: values.apartmentNumber,
      });
      navigate('/login', { replace: true, state: { notice: R.pendingActivation } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const required = (label: string) => [{ required: true, message: R.enterField.replace('{field}', label) }];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Card style={{ width: 'min(420px, 92vw)' }}>
        <Typography.Title level={1} style={{ marginTop: 0 }}>{t.auth.createAccount}</Typography.Title>
        {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
        <Form form={form} layout="vertical" onFinish={(values) => void onFinish(values)}>
          <Form.Item label={R.username} name="username" extra={R.usernameHint}
            rules={[...required(R.username), { pattern: USERNAME_RE, message: R.usernameInvalid }]}>
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item label={R.password} name="password" extra={R.passwordHint}
            rules={[...required(R.password), { min: 15, message: R.passwordTooShort }]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item label={R.confirmPassword} name="confirmPassword" dependencies={['password']}
            rules={[
              ...required(R.confirmPassword),
              {
                validator(_, value: string) {
                  if (!value || form.getFieldValue('password') === value) return Promise.resolve();
                  return Promise.reject(new Error(R.passwordMismatch));
                },
              },
            ]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item label={`${R.email} ${R.optional}`} name="email" extra={R.emailHint}
            rules={[{ type: 'email', message: R.emailInvalid }, { max: 254, message: R.emailInvalid }]}>
            <Input type="email" autoComplete="email" />
          </Form.Item>
          <Form.Item label={R.fullName} name="name" rules={required(R.fullName)}>
            <Input autoComplete="name" />
          </Form.Item>
          <Form.Item label={R.phoneNumber} name="phoneNumber" extra={R.phoneHint}
            rules={[...required(R.phoneNumber), { pattern: /^\d{9,11}$/, message: R.phoneInvalid }]}>
            <Input autoComplete="tel" />
          </Form.Item>
          <Form.Item label={R.birthYear} name="birthYear"
            rules={[
              ...required(R.birthYear),
              {
                validator(_, value: string) {
                  const y = Number(value);
                  if (!value || (Number.isInteger(y) && y >= 1900 && y <= new Date().getFullYear())) return Promise.resolve();
                  return Promise.reject(new Error(R.birthYearInvalid));
                },
              },
            ]}>
            <Input type="number" min="1900" max={String(new Date().getFullYear())} />
          </Form.Item>
          <Form.Item label={R.apartmentNumber} name="apartmentNumber" rules={required(R.apartmentNumber)}>
            <Input />
          </Form.Item>
          <Form.Item>
            <Flex gap={8}>
              <Button type="primary" htmlType="submit" loading={busy}>{R.register}</Button>
              <Button type="text" onClick={() => { form.resetFields(); navigate('/login'); }}>{R.cancel}</Button>
            </Flex>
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
