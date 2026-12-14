import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/auth.service';
import { userService } from '../services/user.service';
import { errorMessage } from '../services/api';
import type { AppUser } from '../types/domain';
import Field from '../components/Field';

/**
 * UC022/UC023: hồ sơ cá nhân của chính tài khoản đăng nhập. Backend không có endpoint
 * đọc hồ sơ riêng nên trang tải qua /users/{username} khi được phép (ADMIN); tài khoản
 * thường tự nhập thông tin hiện tại. Mọi lần lưu gửi kèm version lạc quan đã biết.
 */
export default function ProfilePage() {
  const { username: contextUsername, login, mustChangePassword } = useAuth();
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
      <h1 className="page-title">My profile</h1>
      {mustChangePassword && (
        <div className="error-box" role="alert">
          <strong>You must change your password before continuing.</strong>{' '}
          Use the <strong>Change password</strong> form below — after a successful change,
          the rest of the system (Dashboard, households, fees…) unlocks automatically.
        </div>
      )}
      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}
      {loadNote && <p className="empty">{loadNote}</p>}
      {account && (
        <p className="empty">
          {account.name} ({account.username}) · {(account.roles ?? []).join(', ')}
          {account.status ? ` · ${account.status}` : ''}
          {account.lockKind ? ` · ${account.lockKind}` : ''}
        </p>
      )}

      <div className="panel">
        <h2>Contact details</h2>
        <form className="form-grid" onSubmit={onSaveProfile}>
          <Field label="Phone number">
            <input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} />
          </Field>
          <Field label="Email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Current password">
            <input
              type="password" value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </Field>
          <button className="btn" type="submit">Save profile</button>
        </form>
        <p className="empty">Changing or clearing the email requires the current password.</p>
      </div>

      <div className="panel">
        <h2>Change password</h2>
        <form className="form-grid" onSubmit={onChangePassword}>
          <Field label="Password change current password">
            <input
              type="password" value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              autoComplete="current-password" required
            />
          </Field>
          <Field label="New password">
            <input
              type="password" value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              autoComplete="new-password" required
            />
          </Field>
          <Field label="Confirm new password">
            <input
              type="password" value={pwForm.confirmNewPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmNewPassword: e.target.value })}
              autoComplete="new-password" required
            />
          </Field>
          <button className="btn" type="submit">Change password</button>
        </form>
      </div>
    </div>
  );
}
