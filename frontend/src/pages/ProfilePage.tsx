import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/auth.service';
import { landingPathForToken } from '../services/tokenClaims';
import { useLocale } from '../i18n/LocaleContext';
import { errorMessage } from '../services/api';
import type { AppUser } from '../types/domain';
import PageHeader from '../components/PageHeader';
import { Alert, Button, Card, Flex, Form, Input, Tabs, Typography } from 'antd';

interface ContactValues {
  phoneNumber?: string;
  email?: string;
  currentPassword?: string;
}

interface PasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

function normalize(value?: string | null): string {
  return (value ?? '').trim().toLowerCase();
}

/**
 * Tài khoản của tôi (UC022 thông tin liên hệ + UC023 đổi mật khẩu).
 * - Tải hồ sơ của chính tài khoản qua GET /auth/me (mọi vai trò) để điền sẵn biểu mẫu,
 *   kèm trường chỉ-xem: tên đăng nhập, trạng thái tài khoản, hồ sơ cư dân gắn kèm.
 * - Phiên hạn chế phải đổi mật khẩu: chỉ hiện tab Đổi mật khẩu (mặc định), ẩn tab liên hệ.
 */
export default function ProfilePage() {
  const { username: contextUsername, login, mustChangePassword, token } = useAuth();
  const { t } = useLocale();
  const P = t.pages.profilePage;
  const navigate = useNavigate();
  const username = contextUsername ?? localStorage.getItem('auth_username');
  const [account, setAccount] = useState<AppUser | null>(null);
  const [loadNote, setLoadNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [contactForm] = Form.useForm<ContactValues>();
  const [passwordForm] = Form.useForm<PasswordValues>();
  const watchedEmail = Form.useWatch('email', contactForm);
  const emailChanged = account !== null && normalize(watchedEmail) !== normalize(account.email);

  const loadProfile = useCallback(async () => {
    if (!username || mustChangePassword) return;
    try {
      const own = await authService.getMe();
      setAccount(own);
      contactForm.setFieldsValue({ phoneNumber: own.phoneNumber ?? '', email: own.email ?? '' });
      setVersion(own.version);
    } catch {
      setLoadNote(P.loadNote);
    }
  }, [username, mustChangePassword, contactForm, P.loadNote]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function onSaveProfile(values: ContactValues) {
    setError(null);
    setSuccess(null);
    setNotice(null);
    // Chưa có thay đổi (sau chuẩn hoá) thì không gửi cập nhật rỗng lên server.
    if (account && normalize(values.phoneNumber) === normalize(account.phoneNumber)
      && normalize(values.email) === normalize(account.email)) {
      setNotice(P.noChanges);
      return;
    }
    try {
      const updated = await authService.updateProfile({
        phoneNumber: values.phoneNumber ?? '',
        email: values.email ?? '',
        currentPassword: emailChanged ? (values.currentPassword || undefined) : undefined,
        version,
      });
      setAccount(updated);
      contactForm.setFieldsValue({
        phoneNumber: updated.phoneNumber ?? values.phoneNumber ?? '',
        email: updated.email ?? values.email ?? '',
        currentPassword: '',
      });
      setVersion(updated.version);
      setSuccess(P.updated);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onChangePassword(values: PasswordValues) {
    setError(null);
    setSuccess(null);
    setNotice(null);
    const wasRestricted = mustChangePassword;
    try {
      const response = await authService.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmNewPassword: values.confirmNewPassword,
      });
      // Backend thu hồi mọi phiên cũ (kể cả phiên khác) và phát hành token mới: lưu lại để không bị đăng xuất.
      if (response.token && username) {
        login(username, response.token);
      }
      passwordForm.resetFields();
      if (wasRestricted) {
        // Đổi xong từ phiên hạn chế: hệ thống mở khóa — đưa thẳng về trang đích theo vai trò.
        navigate(landingPathForToken(response.token ?? token), { replace: true });
        return;
      }
      setSuccess(P.passwordChanged);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const statusLabel = !account?.status ? ''
    : account.status === 'ACTIVE' ? t.pages.users.statusActive
    : account.status === 'LOCKED' ? t.pages.users.statusLocked
    : account.status === 'CANCELLED' ? t.pages.users.statusCancelled
    : account.status === 'PENDING_ACTIVATION' ? t.pages.users.statusPending
    : String(account.status);

  const contactTab = {
    key: 'contact', label: P.contactDetails,
    children: (
      <Card style={{ marginBottom: 18 }}>
        <Form form={contactForm} name="contact" layout="vertical" onFinish={(v) => void onSaveProfile(v)}>
          <Form.Item label={P.phoneNumber} name="phoneNumber"
            rules={[{ pattern: /^\d{9,11}$/, message: P.phoneInvalid }]}>
            <Input />
          </Form.Item>
          <Form.Item label={P.email} name="email" extra={P.emailHint}
            rules={[{ type: 'email', message: P.emailInvalid }, { max: 254, message: P.emailInvalid }]}>
            <Input type="email" />
          </Form.Item>
          {emailChanged && (
            <Form.Item label={P.yourCurrentPassword} name="currentPassword"
              rules={[{ required: true, message: P.currentPasswordRequired }]}>
              <Input.Password autoComplete="current-password" />
            </Form.Item>
          )}
          <Flex gap={8}>
            <Button htmlType="submit" type="primary">{P.saveProfile}</Button>
            <Button type="text" onClick={() => {
              contactForm.setFieldsValue({
                phoneNumber: account?.phoneNumber ?? '', email: account?.email ?? '', currentPassword: '',
              });
              setNotice(null);
            }}>{P.cancel}</Button>
          </Flex>
        </Form>
      </Card>
    ),
  };

  const passwordTab = {
    key: 'password', label: P.changePasswordTab,
    children: (
      <Card style={{ marginBottom: 18 }}>
        <Form form={passwordForm} name="password" layout="vertical" onFinish={(v) => void onChangePassword(v)}>
          <Form.Item label={P.currentPassword} name="currentPassword" rules={[{ required: true, message: P.enterCurrentPassword }]}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item label={P.newPassword} name="newPassword" extra={P.passwordPolicyHint}
            rules={[
              { required: true, message: P.enterNewPassword },
              { min: 15, message: P.passwordTooShort },
              {
                validator(_, value: string) {
                  if (!value || passwordForm.getFieldValue('currentPassword') !== value) return Promise.resolve();
                  return Promise.reject(new Error(P.newPasswordSame));
                },
              },
            ]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            label={P.confirmNewPassword}
            name="confirmNewPassword"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: P.enterConfirmPassword },
              {
                validator(_, value: string) {
                  if (!value || passwordForm.getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error(P.passwordMismatch));
                },
              },
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Flex gap={8}>
            <Button htmlType="submit" type="primary">{P.changePassword}</Button>
            <Button type="text" onClick={() => passwordForm.resetFields()}>{P.cancel}</Button>
          </Flex>
        </Form>
      </Card>
    ),
  };

  return (
    <div>
      <PageHeader title={P.title} />
      {mustChangePassword && (
        <Alert
          role="alert"
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          title={<><strong>{t.profile.restrictedTitle}</strong>{' '}{t.profile.restrictedBody}</>}
        />
      )}
      {error && <Alert type="error" showIcon style={{ marginBottom: 14 }} title={error} />}
      {success && <Alert type="success" showIcon style={{ marginBottom: 14 }} title={success} />}
      {notice && <Alert type="info" showIcon style={{ marginBottom: 14 }} title={notice} />}
      {loadNote && <Typography.Text type="secondary">{loadNote}</Typography.Text>}
      {account && (
        <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
          {P.usernameWord}: {account.username} · {P.accountStatusWord}: {statusLabel}
          {' · '}{P.linkedResident}: {account.residentFullName
            ? `${account.residentFullName}${account.apartmentNumber ? ` (${account.apartmentNumber})` : ''}`
            : P.noResidentLinked}
        </Typography.Text>
      )}

      <Tabs
        defaultActiveKey={mustChangePassword ? 'password' : 'contact'}
        items={mustChangePassword ? [passwordTab] : [contactTab, passwordTab]}
      />
    </div>
  );
}
