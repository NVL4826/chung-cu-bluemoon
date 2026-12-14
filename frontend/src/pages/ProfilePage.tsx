import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/auth.service';
import { userService } from '../services/user.service';
import { useLocale } from '../i18n/LocaleContext';
import { errorMessage } from '../services/api';
import type { AppUser } from '../types/domain';
import PageHeader from '../components/PageHeader';
import { Alert, Button, Card, Form, Input, Tabs, Typography } from 'antd';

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

const GRID_STYLE: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
  gap: 12,
  alignItems: 'end',
};

/**
 * Hồ sơ cá nhân của chính tài khoản đăng nhập. Backend không có endpoint đọc hồ sơ
 * riêng nên trang tải qua /users/{username} khi được phép (ADMIN); tài khoản thường
 * tự nhập thông tin hiện tại. Mọi lần lưu gửi kèm version lạc quan đã biết.
 */
export default function ProfilePage() {
  const { username: contextUsername, login, mustChangePassword } = useAuth();
  const { t } = useLocale();
  const username = contextUsername ?? localStorage.getItem('auth_username');
  const [account, setAccount] = useState<AppUser | null>(null);
  const [loadNote, setLoadNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [contactForm] = Form.useForm<ContactValues>();
  const [passwordForm] = Form.useForm<PasswordValues>();

  const loadProfile = useCallback(async () => {
    if (!username) return;
    // Phiên hạn chế (phải đổi mật khẩu lần đầu): backend chỉ cho đổi mật khẩu/hồ sơ,
    // gọi tải hồ sơ chắc chắn 403 — bỏ qua; banner phía dưới giao diện sẽ báo rõ cho người dùng.
    if (mustChangePassword) {
      return;
    }
    try {
      const own = await userService.getByUsername(username);
      setAccount(own);
      contactForm.setFieldsValue({ phoneNumber: own.phoneNumber ?? '', email: own.email ?? '' });
      setVersion(own.version);
    } catch {
      // Tài khoản thường không đọc được /users/{username} (chỉ ADMIN): giữ form trống để tự nhập.
      setLoadNote(t.pages.profilePage.loadNote);
    }
  }, [username, mustChangePassword, contactForm]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function onSaveProfile(values: ContactValues) {
    setError(null);
    setSuccess(null);
    try {
      const updated = await authService.updateProfile({
        phoneNumber: values.phoneNumber ?? '',
        email: values.email ?? '',
        currentPassword: values.currentPassword || undefined,
        version,
      });
      setAccount(updated);
      contactForm.setFieldsValue({
        phoneNumber: updated.phoneNumber ?? values.phoneNumber ?? '',
        email: updated.email ?? values.email ?? '',
        currentPassword: '',
      });
      setVersion(updated.version);
      setSuccess(t.pages.profilePage.updated);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onChangePassword(values: PasswordValues) {
    setError(null);
    setSuccess(null);
    try {
      const response = await authService.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmNewPassword: values.confirmNewPassword,
      });
      // Backend thu hồi mọi phiên cũ và phát hành token mới: lưu lại để không bị đăng xuất.
      if (response.token && username) {
        login(username, response.token);
      }
      passwordForm.resetFields();
      setSuccess(t.pages.profilePage.passwordChanged);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <PageHeader title={t.pages.profilePage.title} />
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
      {loadNote && <Typography.Text type="secondary">{loadNote}</Typography.Text>}
      {account && (
        <Typography.Text type="secondary">
          {account.name} ({account.username}) · {(account.roles ?? []).join(', ')}
          {account.status ? ` · ${account.status === 'ACTIVE' ? t.pages.users.statusActive : account.status === 'LOCKED' ? t.pages.users.statusLocked : account.status === 'CANCELLED' ? t.pages.users.statusCancelled : account.status === 'PENDING_ACTIVATION' ? t.pages.users.statusPending : account.status}` : ''}
          {account.lockKind ? ` · ${account.lockKind}` : ''}
        </Typography.Text>
      )}

      <Tabs
        defaultActiveKey="contact"
        items={[
          {
            key: 'contact', label: t.pages.profilePage.contactDetails,
            children: (
      <Card style={{ marginBottom: 18 }}>
        <Form form={contactForm} name="contact" layout="vertical" onFinish={(v) => void onSaveProfile(v)} style={GRID_STYLE}>
          <Form.Item label={t.pages.profilePage.phoneNumber} name="phoneNumber" style={{ marginBottom: 0 }}>
            <Input />
          </Form.Item>
          <Form.Item label={t.pages.profilePage.email} name="email" style={{ marginBottom: 0 }}>
            <Input type="email" />
          </Form.Item>
          <Form.Item label={t.pages.profilePage.yourCurrentPassword} name="currentPassword" style={{ marginBottom: 0 }}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Button htmlType="submit" type="primary">{t.pages.profilePage.saveProfile}</Button>
        </Form>
        <Typography.Text type="secondary">{t.pages.profilePage.emailHint}</Typography.Text>
      </Card>
            ),
          },
          {
            key: 'password', label: t.pages.profilePage.changePasswordTab,
            children: (
      <Card style={{ marginBottom: 18 }}>
        <Form form={passwordForm} name="password" layout="vertical" onFinish={(v) => void onChangePassword(v)} style={GRID_STYLE}>
          <Form.Item label={t.pages.profilePage.currentPassword} name="currentPassword" rules={[{ required: true, message: t.pages.profilePage.currentPassword }]} style={{ marginBottom: 0 }}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item label={t.pages.profilePage.newPassword} name="newPassword" rules={[{ required: true, message: t.pages.profilePage.newPassword }]} style={{ marginBottom: 0 }}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            label={t.pages.profilePage.confirmNewPassword}
            name="confirmNewPassword"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: t.pages.profilePage.confirmNewPassword },
              {
                validator(_, value: string) {
                  if (!value || passwordForm.getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error(t.pages.profilePage.passwordMismatch));
                },
              },
            ]}
            style={{ marginBottom: 0 }}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Button htmlType="submit" type="primary">{t.pages.profilePage.changePassword}</Button>
        </Form>
      </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
