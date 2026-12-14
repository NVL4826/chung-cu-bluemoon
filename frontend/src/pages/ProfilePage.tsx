import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/auth.service';
import { userService } from '../services/user.service';
import { useLocale } from '../i18n/LocaleContext';
import { errorMessage } from '../services/api';
import type { AppUser } from '../types/domain';
import Field from '../components/Field';
import { Alert, Button, Card, Input, Typography } from 'antd';

/**
 * UC022/UC023: hồ sơ cá nhân của chính tài khoản đăng nhập. Backend không có endpoint
 * đọc hồ sơ riêng nên trang tải qua /users/{username} khi được phép (ADMIN); tài khoản
 * thường tự nhập thông tin hiện tại. Mọi lần lưu gửi kèm version lạc quan đã biết.
 */
export default function ProfilePage() {
  const { username: contextUsername, login, mustChangePassword } = useAuth();
  const { t } = useLocale();
  const username = contextUsername ?? localStorage.getItem('auth_username');
  const [account, setAccount] = useState<AppUser | null>(null);
  const [loadNote, setLoadNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmNewPassword: '' });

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
      setPhoneNumber(own.phoneNumber ?? '');
      setEmail(own.email ?? '');
      setVersion(own.version);
    } catch {
      // Tài khoản thường không đọc được /users/{username} (chỉ ADMIN): giữ form trống để tự nhập.
      setLoadNote('Current details could not be loaded automatically; enter the values to save.');
    }
  }, [username, mustChangePassword]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function onSaveProfile(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const updated = await authService.updateProfile({
        phoneNumber, email, currentPassword: currentPassword || undefined, version,
      });
      setAccount(updated);
      setPhoneNumber(updated.phoneNumber ?? phoneNumber);
      setEmail(updated.email ?? email);
      setVersion(updated.version);
      setCurrentPassword('');
      setSuccess('Profile updated.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onChangePassword(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (pwForm.confirmNewPassword !== pwForm.newPassword) {
      setError('New password confirmation does not match the new password');
      return;
    }
    try {
      const response = await authService.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
        confirmNewPassword: pwForm.confirmNewPassword,
      });
      // Backend thu hồi mọi phiên cũ và phát hành token mới: lưu lại để không bị đăng xuất.
      if (response.token && username) {
        login(username, response.token);
      }
      setPwForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
      setSuccess('Password changed. Your current session stays signed in.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>My profile</Typography.Title>
      {mustChangePassword && (
        <Alert
          role="alert"
          type='warning'
          showIcon
          style={{ marginBottom: 14 }}
          message={<><strong>{t.profile.restrictedTitle}</strong>{' '}{t.profile.restrictedBody}</>}
        />
      )}
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={error}></Alert>}
      {success && <Alert
        type='success'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={success}></Alert>}
      {loadNote && <Typography.Text type='secondary'>{loadNote}</Typography.Text>}
      {account && (
        <Typography.Text type='secondary'>
          {account.name} ({account.username}) · {(account.roles ?? []).join(', ')}
          {account.status ? ` · ${account.status}` : ''}
          {account.lockKind ? ` · ${account.lockKind}` : ''}
        </Typography.Text>
      )}

      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Contact details</Typography.Title>
        <form onSubmit={onSaveProfile} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Phone number">
            <Input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} />
          </Field>
          <Field label="Email">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Your current password">
            <Input.Password
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password" />
          </Field>
          <Button htmlType='submit' type='primary'>Save profile</Button>
        </form>
        <Typography.Text type='secondary'>Changing or clearing the email requires the current password.</Typography.Text>
      </Card>

      <Card style={{
        marginBottom: 18
      }}>
        <Typography.Title
          level={2}
          style={{
            marginTop: 0
          }}>Change password</Typography.Title>
        <form onSubmit={onChangePassword} style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 12,
          alignItems: 'end'
        }}>
          <Field label="Current password">
            <Input.Password
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              autoComplete="current-password"
              required />
          </Field>
          <Field label="New password">
            <Input.Password
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              autoComplete="new-password"
              required />
          </Field>
          <Field label="Confirm new password">
            <Input.Password
              value={pwForm.confirmNewPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmNewPassword: e.target.value })}
              autoComplete="new-password"
              required />
          </Field>
          <Button htmlType='submit' type='primary'>Change password</Button>
        </form>
      </Card>
    </div>
  );
}
